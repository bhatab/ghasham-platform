import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { testAnswerRateLimit } from "@/lib/ratelimit";
import { finalizeTrainingTest, safeChoiceOrder } from "@/lib/training-tests";

type IncomingAnswer = {
  req_id?: unknown;
  question_id?: unknown;
  selected_display_index?: unknown;
  client_answered_at?: unknown;
  response_time_ms?: unknown;
};

function parseClientDate(value: unknown, floor: Date) {
  const now = new Date();
  const parsed = typeof value === "string" || typeof value === "number" ? new Date(value) : now;
  if (Number.isNaN(parsed.getTime())) return now;
  const min = floor.getTime() - 60 * 60 * 1000;
  const max = now.getTime() + 60 * 1000;
  return new Date(Math.max(min, Math.min(max, parsed.getTime())));
}

function cleanRequestId(value: unknown) {
  if (typeof value !== "string") return "";
  const id = value.trim();
  return /^[A-Za-z0-9:_-]{8,80}$/.test(id) ? id : "";
}

function cleanEntityId(value: unknown) {
  if (typeof value !== "string") return "";
  const id = value.trim();
  return id.length <= 191 && /^[A-Za-z0-9_-]+$/.test(id) ? id : "";
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ testId: string }> }) {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > 256_000) {
    return NextResponse.json({ error: "PAYLOAD_TOO_LARGE" }, { status: 413 });
  }

  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const rate = await testAnswerRateLimit.limit(user.id);
  if (!rate.success) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });

  const { testId } = await params;
  let body: { requests?: IncomingAnswer[]; current_position?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  }

  const incoming = Array.isArray(body.requests) ? body.requests.slice(0, 100) : [];
  if (incoming.length === 0) return NextResponse.json({ error: "NO_REQUESTS" }, { status: 422 });

  const test = await prisma.trainingTest.findFirst({
    where: { id: testId, userId: user.id },
    select: {
      id: true,
      status: true,
      revealMode: true,
      startedAt: true,
      expiresAt: true,
      questionCount: true,
      items: {
        where: {
          questionId: {
            in: incoming
              .map((item) => cleanEntityId(item.question_id))
              .filter(Boolean),
          },
        },
        select: {
          questionId: true,
          choiceOrder: true,
          question: { select: { correctOption: true } },
        },
      },
    },
  });
  if (!test) return NextResponse.json({ error: "TEST_NOT_FOUND" }, { status: 404 });
  if (test.status === "active" && test.expiresAt && test.expiresAt.getTime() <= Date.now()) {
    await finalizeTrainingTest({ testId: test.id, userId: user.id });
    const results = incoming.flatMap((item) => {
      const requestId = cleanRequestId(item.req_id);
      return requestId ? [{ req_id: requestId, ack: true, ignored: "TEST_COMPLETED" }] : [];
    });
    return NextResponse.json({ results }, { headers: { "Cache-Control": "no-store" } });
  }
  if (test.status !== "active") {
    // A stale queue can survive on another device after a test is completed/abandoned.
    // ACK owned stale requests without applying them so the client can safely clear its durability queue.
    const results = incoming.flatMap((item) => {
      const requestId = cleanRequestId(item.req_id);
      return requestId ? [{ req_id: requestId, ack: true, ignored: `TEST_${test.status.toUpperCase()}` }] : [];
    });
    return NextResponse.json({ results }, { headers: { "Cache-Control": "no-store" } });
  }

  const itemByQuestion = new Map(test.items.map((item) => [item.questionId, item] as const));
  const normalized = incoming.flatMap((item) => {
    const requestId = cleanRequestId(item.req_id);
    const questionId = cleanEntityId(item.question_id);
    const selectedDisplayIndex = Number(item.selected_display_index);
    const testItem = itemByQuestion.get(questionId);
    if (!requestId || !testItem || !Number.isInteger(selectedDisplayIndex) || selectedDisplayIndex < 0 || selectedDisplayIndex > 3) return [];
    const order = safeChoiceOrder(testItem.choiceOrder);
    const selectedOption = order[selectedDisplayIndex];
    if (selectedOption === undefined) return [];
    const responseTimeRaw = Number(item.response_time_ms);
    return [{
      requestId,
      questionId,
      selectedDisplayIndex,
      selectedOption,
      isCorrect: selectedOption === testItem.question.correctOption,
      clientAnsweredAt: parseClientDate(item.client_answered_at, test.startedAt),
      responseTimeMs: Number.isFinite(responseTimeRaw) ? Math.max(0, Math.min(Math.floor(responseTimeRaw), 24 * 60 * 60 * 1000)) : null,
      choiceOrder: order,
      correctOption: testItem.question.correctOption,
    }];
  });
  if (normalized.length === 0) return NextResponse.json({ error: "NO_VALID_REQUESTS" }, { status: 422 });

  const uniqueByRequest = Array.from(new Map(normalized.map((item) => [item.requestId, item] as const)).values());
  const existingLockedAnswers = test.revealMode === "immediate"
    ? await prisma.trainingTestAnswer.findMany({
        where: { testId: test.id, questionId: { in: uniqueByRequest.map((item) => item.questionId) } },
        select: { questionId: true },
      })
    : [];
  const lockedQuestionIds = new Set(existingLockedAnswers.map((answer) => answer.questionId));

  const existing = await prisma.trainingTestAnswerMutation.findMany({
    where: { requestId: { in: uniqueByRequest.map((item) => item.requestId) } },
    select: { requestId: true, testId: true, questionId: true },
  });
  const existingByRequest = new Map(existing.map((item) => [item.requestId, item] as const));
  const existingIds = new Set<string>();
  const conflictingIds = new Set<string>();
  for (const entry of uniqueByRequest) {
    const stored = existingByRequest.get(entry.requestId);
    if (!stored) continue;
    if (stored.testId === test.id && stored.questionId === entry.questionId) existingIds.add(entry.requestId);
    else conflictingIds.add(entry.requestId);
  }
  let fresh = uniqueByRequest.filter((item) =>
    !existingIds.has(item.requestId) &&
    !conflictingIds.has(item.requestId) &&
    !lockedQuestionIds.has(item.questionId),
  );
  if (test.revealMode === "immediate") {
    const firstByQuestion = new Map<string, (typeof fresh)[number]>();
    for (const entry of fresh) {
      const current = firstByQuestion.get(entry.questionId);
      if (!current || entry.clientAnsweredAt.getTime() < current.clientAnsweredAt.getTime()) {
        firstByQuestion.set(entry.questionId, entry);
      }
    }
    fresh = Array.from(firstByQuestion.values());
  }

  if (fresh.length) {
    await prisma.trainingTestAnswerMutation.createMany({
      data: fresh.map((item) => ({
        requestId: item.requestId,
        testId: test.id,
        userId: user.id,
        questionId: item.questionId,
        selectedOption: item.selectedOption,
        isCorrect: item.isCorrect,
        clientAnsweredAt: item.clientAnsweredAt,
        responseTimeMs: item.responseTimeMs,
      })),
      skipDuplicates: true,
    });
  }

  const affectedQuestionIds = Array.from(new Set(uniqueByRequest.map((item) => item.questionId)));
  const mutableQuestionIds = affectedQuestionIds.filter((questionId) => !lockedQuestionIds.has(questionId));
  const latestMutations = await Promise.all(
    mutableQuestionIds.map((questionId) =>
      prisma.trainingTestAnswerMutation.findFirst({
        where: { testId: test.id, userId: user.id, questionId },
        orderBy: test.revealMode === "immediate"
          ? [{ clientAnsweredAt: "asc" }, { receivedAt: "asc" }]
          : [{ clientAnsweredAt: "desc" }, { receivedAt: "desc" }],
      }),
    ),
  );

  await prisma.$transaction(async (tx) => {
    // This conditional write acquires the test-row lock before canonical answers are changed.
    // Finishing the test uses the same row, so the final score cannot race a last answer commit.
    const activeLock = await tx.trainingTest.updateMany({
      where: { id: test.id, userId: user.id, status: "active" },
      data: { lastActivityAt: new Date() },
    });
    if (!activeLock.count) return;

    for (const latest of latestMutations) {
      if (!latest) continue;
      await tx.trainingTestAnswer.upsert({
        where: { testId_questionId: { testId: test.id, questionId: latest.questionId } },
        create: {
          testId: test.id,
          userId: user.id,
          questionId: latest.questionId,
          selectedOption: latest.selectedOption,
          isCorrect: latest.isCorrect,
          clientAnsweredAt: latest.clientAnsweredAt,
          responseTimeMs: latest.responseTimeMs,
        },
        update: {
          selectedOption: latest.selectedOption,
          isCorrect: latest.isCorrect,
          clientAnsweredAt: latest.clientAnsweredAt,
          responseTimeMs: latest.responseTimeMs,
          answeredAt: new Date(),
        },
      });
    }

    const currentPositionRaw = Number(body.current_position);
    const currentPosition = Number.isInteger(currentPositionRaw)
      ? Math.max(0, Math.min(currentPositionRaw, Math.max(test.questionCount - 1, 0)))
      : undefined;
    const answeredCount = await tx.trainingTestAnswer.count({ where: { testId: test.id } });
    await tx.trainingTest.update({
      where: { id: test.id },
      data: {
        ...(currentPosition !== undefined ? { currentPosition } : {}),
        answeredCount,
        unansweredCount: Math.max(0, test.questionCount - answeredCount),
      },
    });
  });

  const latestAnswers = await prisma.trainingTestAnswer.findMany({
    where: { testId: test.id, questionId: { in: affectedQuestionIds } },
    select: { questionId: true, selectedOption: true, isCorrect: true, clientAnsweredAt: true },
  });
  const latestByQuestion = new Map(latestAnswers.map((answer) => [answer.questionId, answer] as const));
  const result = uniqueByRequest.map((entry) => {
    const item = itemByQuestion.get(entry.questionId)!;
    const order = safeChoiceOrder(item.choiceOrder);
    const latest = latestByQuestion.get(entry.questionId);
    const selectedDisplayIndex = latest ? order.indexOf(latest.selectedOption) : entry.selectedDisplayIndex;
    const response: Record<string, unknown> = {
      req_id: entry.requestId,
      ack: !conflictingIds.has(entry.requestId),
      question_id: entry.questionId,
      selected_display_index: selectedDisplayIndex >= 0 ? selectedDisplayIndex : entry.selectedDisplayIndex,
      client_answered_at: latest?.clientAnsweredAt.toISOString() ?? entry.clientAnsweredAt.toISOString(),
    };
    if (test.revealMode === "immediate" && latest) {
      response.is_correct = latest.isCorrect;
      response.correct_display_index = order.indexOf(item.question.correctOption);
    }
    if (conflictingIds.has(entry.requestId)) response.error = "REQUEST_ID_CONFLICT";
    return response;
  });

  return NextResponse.json({ results: result }, { headers: { "Cache-Control": "no-store" } });
}
