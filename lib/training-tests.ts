import "server-only";

import { randomInt } from "node:crypto";

import {
  TRAINING_TEST_MAX_QUESTIONS,
  TRAINING_TEST_WINDOW_RADIUS,
  type RevealMode,
  type TrainingQuestionPayload,
  type TrainingSessionSnapshot,
} from "@/features/test-prep/model/training-test-contract";
import {
  getMockSectionBounds,
  getMockSectionIndex,
  MOCK_TEST_SECTION_COUNT,
  MOCK_TEST_SECTION_MINUTES,
  MOCK_TEST_SECTION_SECONDS,
} from "@/features/test-prep/model/mock-test-contract";
import prisma from "@/lib/prisma";
import type { CurrentUser } from "@/lib/auth";
import type { TestPrepSubjectKey } from "@/features/test-prep/model/content-contract";
import { awardXpOnce, trainingTestXp, XP_SOURCE } from "@/lib/xp";
import {
  deleteTrainingTestScratch,
  touchTrainingTestScratch,
} from "@/lib/training-note-scratch";

export { TRAINING_TEST_MAX_QUESTIONS, TRAINING_TEST_WINDOW_RADIUS };
export type { RevealMode, TrainingQuestionPayload, TrainingSessionSnapshot };
export type TrainingTestSubject = TestPrepSubjectKey;

export async function ensureTrainingTestXp(
  userId: string,
  test: CompletedTrainingTest,
) {
  await awardXpOnce({
    userId,
    courseId: test.courseId,
    sourceType: XP_SOURCE.trainingTest,
    sourceId: test.id,
    xp: trainingTestXp({
      correctCount: test.correctCount,
      scorePercent: test.scorePercent,
    }),
    metadata: {
      scorePercent: test.scorePercent,
      correctCount: test.correctCount,
      questionCount: test.questionCount,
    },
  });
}

export function safeChoiceOrder(value: unknown): number[] {
  if (!Array.isArray(value)) return [0, 1, 2, 3];
  const parsed = value.map(Number);
  if (
    parsed.length !== 4 ||
    parsed.some((item) => !Number.isInteger(item) || item < 0 || item > 3) ||
    new Set(parsed).size !== 4
  ) {
    return [0, 1, 2, 3];
  }
  return parsed;
}

export function shuffled<T>(values: readonly T[]): T[] {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
}

export function normalizeSubjectKeys(value: unknown): TrainingTestSubject[] {
  if (!Array.isArray(value)) return [];
  const allowed = new Set<TrainingTestSubject>([
    "math",
    "physics",
    "chemistry",
    "biology",
  ]);
  return Array.from(
    new Set(
      value
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter((item): item is TrainingTestSubject =>
          allowed.has(item as TrainingTestSubject),
        ),
    ),
  );
}

export function normalizeIdArray(value: unknown, max = 5000): string[] {
  if (!Array.isArray(value)) return [];
  return Array.from(
    new Set(
      value
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(
          (item) =>
            Boolean(item) &&
            item.length <= 191 &&
            /^[A-Za-z0-9_-]+$/.test(item),
        ),
    ),
  ).slice(0, max);
}

export type CompletedTrainingTest = {
  id: string;
  courseId: string;
  title: string;
  questionCount: number;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  flaggedCount: number;
  scorePercent: number | null;
  elapsedSeconds: number;
  completedAt: Date | null;
};

const completedTrainingTestSelect = {
  id: true,
  courseId: true,
  title: true,
  questionCount: true,
  correctCount: true,
  wrongCount: true,
  unansweredCount: true,
  flaggedCount: true,
  scorePercent: true,
  elapsedSeconds: true,
  completedAt: true,
} as const;

export async function finalizeTrainingTest({
  testId,
  userId,
  force = false,
  now = new Date(),
}: {
  testId: string;
  userId: string;
  force?: boolean;
  now?: Date;
}): Promise<CompletedTrainingTest | null> {
  const test = await prisma.trainingTest.findFirst({
    where: { id: testId, userId },
    select: {
      id: true,
      status: true,
      questionCount: true,
      startedAt: true,
      durationSeconds: true,
      expiresAt: true,
      generationMode: true,
      deliveryMode: true,
      currentPosition: true,
    },
  });
  if (!test) return null;
  if (test.status === "completed") {
    const existing = await prisma.trainingTest.findUnique({
      where: { id: test.id },
      select: completedTrainingTestSelect,
    });
    if (existing) {
      await Promise.all([
        ensureTrainingTestXp(userId, existing),
        deleteTrainingTestScratch(test.id),
      ]);
    }
    return existing;
  }
  if (test.status !== "active") return null;

  const isElectronicMock =
    test.generationMode === "mock" && test.deliveryMode === "electronic";
  if (isElectronicMock && !force) {
    if (!test.expiresAt || test.expiresAt.getTime() > now.getTime())
      return null;
    const sectionIndex = getMockSectionIndex(test.currentPosition);
    if (sectionIndex < MOCK_TEST_SECTION_COUNT - 1) {
      const bounds = getMockSectionBounds(sectionIndex);
      const nextBounds = getMockSectionBounds(sectionIndex + 1);
      const advanced = await prisma.trainingTest.updateMany({
        where: {
          id: test.id,
          userId,
          status: "active",
          currentPosition: {
            gte: bounds.startPosition,
            lte: bounds.endPosition,
          },
          expiresAt: { lte: now },
        },
        data: {
          currentPosition: nextBounds.startPosition,
          // The next section timer starts only when the student opens the runner again.
          // This prevents dashboard/history housekeeping from consuming section time.
          expiresAt: null,
          lastActivityAt: now,
        },
      });
      if (advanced.count) {
        await prisma.trainingTestQuestion.updateMany({
          where: {
            testId: test.id,
            position: nextBounds.startPosition,
            visitedAt: null,
          },
          data: { visitedAt: now },
        });
      }
      return null;
    }
  }

  if (!force && (!test.expiresAt || test.expiresAt.getTime() > now.getTime()))
    return null;

  const completedAt =
    !force && test.expiresAt && test.expiresAt.getTime() <= now.getTime()
      ? test.expiresAt
      : now;

  const completed = await prisma.$transaction(async (tx) => {
    const claimed = await tx.trainingTest.updateMany({
      where: { id: test.id, userId, status: "active" },
      data: { status: "completed", completedAt, lastActivityAt: completedAt },
    });
    if (!claimed.count) return null;

    const [correctCount, answeredCount, flaggedCount] = await Promise.all([
      tx.trainingTestAnswer.count({
        where: { testId: test.id, isCorrect: true },
      }),
      tx.trainingTestAnswer.count({ where: { testId: test.id } }),
      tx.trainingTestQuestion.count({
        where: { testId: test.id, isFlagged: true },
      }),
    ]);
    const wrongCount = Math.max(0, answeredCount - correctCount);
    const unansweredCount = Math.max(0, test.questionCount - answeredCount);
    const scorePercent = test.questionCount
      ? (correctCount / test.questionCount) * 100
      : 0;
    const rawElapsed = Math.max(
      0,
      Math.floor((completedAt.getTime() - test.startedAt.getTime()) / 1000),
    );
    const elapsedSeconds = test.durationSeconds
      ? Math.min(test.durationSeconds, rawElapsed)
      : rawElapsed;

    return tx.trainingTest.update({
      where: { id: test.id },
      data: {
        answeredCount,
        elapsedSeconds,
        correctCount,
        wrongCount,
        unansweredCount,
        flaggedCount,
        scorePercent,
      },
      select: completedTrainingTestSelect,
    });
  });

  if (completed) {
    await Promise.all([
      ensureTrainingTestXp(userId, completed),
      deleteTrainingTestScratch(test.id),
    ]);
    return completed;
  }
  const existing = await prisma.trainingTest.findFirst({
    where: { id: test.id, userId, status: "completed" },
    select: completedTrainingTestSelect,
  });
  if (existing) {
    await Promise.all([
      ensureTrainingTestXp(userId, existing),
      deleteTrainingTestScratch(test.id),
    ]);
  }
  return existing;
}

export async function finalizeExpiredTrainingTests(
  userId: string,
  courseId?: string | null,
) {
  const now = new Date();
  const expired = await prisma.trainingTest.findMany({
    where: {
      userId,
      status: "active",
      expiresAt: { lte: now },
      ...(courseId ? { courseId } : {}),
    },
    select: { id: true },
    take: 50,
  });
  await Promise.all(
    expired.map((test) =>
      finalizeTrainingTest({ testId: test.id, userId, now }),
    ),
  );
}

export async function getOwnedTrainingTest(testId: string, userId: string) {
  return prisma.trainingTest.findFirst({
    where: { id: testId, userId },
  });
}

export async function getTrainingSessionSnapshot(
  testId: string,
  user: CurrentUser,
): Promise<TrainingSessionSnapshot | null> {
  await finalizeTrainingTest({ testId, userId: user.id });

  // A mock section that was auto-closed while the student was away is parked with
  // expiresAt=null. Start the next independent 25-minute clock only on runner entry.
  const sectionStartedAt = new Date();
  await prisma.trainingTest.updateMany({
    where: {
      id: testId,
      userId: user.id,
      status: "active",
      generationMode: "mock",
      deliveryMode: "electronic",
      expiresAt: null,
    },
    data: {
      expiresAt: new Date(
        sectionStartedAt.getTime() + MOCK_TEST_SECTION_SECONDS * 1000,
      ),
      lastActivityAt: sectionStartedAt,
    },
  });

  const test = await prisma.trainingTest.findFirst({
    where: { id: testId, userId: user.id },
    select: {
      id: true,
      title: true,
      status: true,
      revealMode: true,
      deliveryMode: true,
      generationMode: true,
      questionCount: true,
      currentPosition: true,
      startedAt: true,
      completedAt: true,
      elapsedSeconds: true,
      durationSeconds: true,
      expiresAt: true,
      scorePercent: true,
      correctCount: true,
      wrongCount: true,
      unansweredCount: true,
      flaggedCount: true,
      items: {
        orderBy: { position: "asc" },
        select: {
          questionId: true,
          position: true,
          choiceOrder: true,
          isFlagged: true,
        },
      },
      answers: {
        select: {
          questionId: true,
          selectedOption: true,
          isCorrect: true,
          clientAnsweredAt: true,
        },
      },
    },
  });
  if (!test) return null;
  if (
    test.status === "active" &&
    test.deliveryMode === "electronic" &&
    test.generationMode !== "mock"
  ) {
    await touchTrainingTestScratch(test.id);
  }

  const itemsByQuestion = new Map(
    test.items.map((item) => [item.questionId, item] as const),
  );
  const revealFeedback =
    test.status === "completed" || test.revealMode === "immediate";
  const answers: TrainingSessionSnapshot["answers"] = {};

  for (const answer of test.answers) {
    const item = itemsByQuestion.get(answer.questionId);
    if (!item) continue;
    const order = safeChoiceOrder(item.choiceOrder);
    const selectedDisplayIndex = order.indexOf(answer.selectedOption);
    const payload: TrainingSessionSnapshot["answers"][string] = {
      selectedDisplayIndex:
        selectedDisplayIndex >= 0 ? selectedDisplayIndex : 0,
      clientAnsweredAt: answer.clientAnsweredAt.toISOString(),
    };
    if (revealFeedback) {
      // Fetching the correct display index is deferred to question-window requests.
      payload.isCorrect = answer.isCorrect;
    }
    answers[answer.questionId] = payload;
  }

  return {
    id: test.id,
    title: test.title,
    status: test.status,
    revealMode: test.revealMode,
    deliveryMode: test.deliveryMode,
    generationMode: test.generationMode,
    questionCount: test.questionCount,
    currentPosition: Math.min(
      Math.max(test.currentPosition, 0),
      Math.max(test.questionCount - 1, 0),
    ),
    startedAt: test.startedAt.toISOString(),
    completedAt: test.completedAt?.toISOString() ?? null,
    elapsedSeconds: test.elapsedSeconds,
    durationSeconds: test.durationSeconds,
    expiresAt: test.expiresAt?.toISOString() ?? null,
    scorePercent: test.scorePercent,
    correctCount: test.correctCount,
    wrongCount: test.wrongCount,
    unansweredCount: test.unansweredCount,
    flaggedCount: test.flaggedCount,
    mockSection:
      test.generationMode === "mock" && test.deliveryMode === "electronic"
        ? (() => {
            const bounds = getMockSectionBounds(
              getMockSectionIndex(test.currentPosition),
            );
            return {
              ...bounds,
              count: MOCK_TEST_SECTION_COUNT,
              minutes: MOCK_TEST_SECTION_MINUTES,
            };
          })()
        : null,
    questionIds: test.items.map((item) => item.questionId),
    flags: Object.fromEntries(
      test.items.map((item) => [item.questionId, item.isFlagged]),
    ),
    answers,
  };
}

export async function getTrainingQuestionWindow({
  testId,
  userId,
  start,
  end,
}: {
  testId: string;
  userId: string;
  start: number;
  end: number;
}): Promise<TrainingQuestionPayload[] | null> {
  await finalizeTrainingTest({ testId, userId });
  const test = await prisma.trainingTest.findFirst({
    where: { id: testId, userId },
    select: {
      id: true,
      status: true,
      revealMode: true,
      expiresAt: true,
      generationMode: true,
      deliveryMode: true,
      currentPosition: true,
      items: {
        where: { position: { gte: start, lte: end } },
        orderBy: { position: "asc" },
        select: {
          position: true,
          questionId: true,
          choiceOrder: true,
          isFlagged: true,
          question: {
            select: {
              id: true,
              prompt: true,
              promptContent: true,
              optionA: true,
              optionAContent: true,
              optionB: true,
              optionBContent: true,
              optionC: true,
              optionCContent: true,
              optionD: true,
              optionDContent: true,
              correctOption: true,
              imageMimeType: true,
              _count: { select: { explanationVideos: true } },
              updatedAt: true,
            },
          },
        },
      },
      answers: {
        select: {
          questionId: true,
          selectedOption: true,
          isCorrect: true,
        },
      },
    },
  });
  if (!test) return null;

  const isElectronicMock =
    test.generationMode === "mock" && test.deliveryMode === "electronic";
  if (isElectronicMock && test.status === "active" && !test.expiresAt)
    return [];
  const bounds = isElectronicMock
    ? getMockSectionBounds(getMockSectionIndex(test.currentPosition))
    : null;
  const visibleItems = bounds
    ? test.items.filter(
        (item) =>
          item.position >= bounds.startPosition &&
          item.position <= bounds.endPosition,
      )
    : test.items;
  const answers = new Map(
    test.answers.map((answer) => [answer.questionId, answer] as const),
  );
  const revealFeedback =
    test.status === "completed" || test.revealMode === "immediate";

  return visibleItems.map((item) => {
    const canonical = [
      item.question.optionA,
      item.question.optionB,
      item.question.optionC,
      item.question.optionD,
    ];
    const order = safeChoiceOrder(item.choiceOrder);
    const answer = answers.get(item.questionId);
    const selectedDisplayIndex = answer
      ? order.indexOf(answer.selectedOption)
      : -1;
    const correctDisplayIndex = order.indexOf(item.question.correctOption);
    const payload: TrainingQuestionPayload = {
      id: item.questionId,
      position: item.position,
      prompt: item.question.prompt,
      promptContent: item.question.promptContent,
      options: order.map((canonicalIndex) => canonical[canonicalIndex] ?? ""),
      optionsContent: order.map((canonicalIndex) => [item.question.optionAContent, item.question.optionBContent, item.question.optionCContent, item.question.optionDContent][canonicalIndex]),
      imageUrl: item.question.imageMimeType
        ? `/api/tests/training/${test.id}/questions/${item.question.id}/image?v=${item.question.updatedAt.getTime()}`
        : null,
      hasExplanation: isElectronicMock
        ? false
        : item.question._count.explanationVideos > 0,
      isFlagged: item.isFlagged,
      selectedDisplayIndex:
        selectedDisplayIndex >= 0 ? selectedDisplayIndex : null,
    };
    if (revealFeedback && answer) {
      payload.feedback = {
        isCorrect: answer.isCorrect,
        correctDisplayIndex: correctDisplayIndex >= 0 ? correctDisplayIndex : 0,
      };
    }
    return payload;
  });
}
