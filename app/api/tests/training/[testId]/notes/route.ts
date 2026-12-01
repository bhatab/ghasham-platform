import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getMockSectionBounds, getMockSectionIndex } from "@/features/test-prep/model/mock-test-contract";

import { getCurrentUser } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { testMutationRateLimit } from "@/lib/ratelimit";
import {
  getTrainingQuestionScratch,
  saveTrainingQuestionScratch,
  TrainingNoteStorageLimitError,
  TRAINING_NOTE_MAX_RAW_QUESTION_BYTES,
} from "@/lib/training-note-scratch";

const questionIdSchema = z.string().trim().min(1).max(191).regex(/^[A-Za-z0-9_-]+$/);
const notesSchema = z.object({
  questionId: questionIdSchema,
  notes: z.string().max(TRAINING_NOTE_MAX_RAW_QUESTION_BYTES),
}).strict();

async function questionAccess(testId: string, questionId: string, userId: string) {
  const item = await prisma.trainingTestQuestion.findFirst({
    where: {
      testId,
      questionId,
      test: { userId, status: "active", deliveryMode: "electronic" },
    },
    select: {
      position: true,
      test: { select: { generationMode: true, currentPosition: true, expiresAt: true } },
    },
  });
  if (!item) return { allowed: false, error: "QUESTION_NOT_FOUND", status: 404 } as const;
  if (item.test.generationMode === "mock") {
    const bounds = getMockSectionBounds(getMockSectionIndex(item.test.currentPosition));
    if (item.position < bounds.startPosition || item.position > bounds.endPosition) {
      return { allowed: false, error: "MOCK_SECTION_LOCKED", status: 409 } as const;
    }
    if (!item.test.expiresAt || item.test.expiresAt.getTime() <= Date.now()) {
      return { allowed: false, error: "SECTION_TIME_EXPIRED", status: 409 } as const;
    }
  }
  return { allowed: true } as const;
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ testId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { testId } = await params;
  const parsedQuestionId = questionIdSchema.safeParse(request.nextUrl.searchParams.get("questionId"));
  if (!parsedQuestionId.success) return NextResponse.json({ error: "INVALID_QUESTION" }, { status: 422 });

  const access = await questionAccess(testId, parsedQuestionId.data, user.id);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });

  try {
    const notes = await getTrainingQuestionScratch(testId, parsedQuestionId.data);
    return NextResponse.json({ notes }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "NOTES_TEMPORARILY_UNAVAILABLE" }, { status: 503 });
  }
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ testId: string }> }) {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > TRAINING_NOTE_MAX_RAW_QUESTION_BYTES + 8_000) {
    return NextResponse.json({ error: "PAYLOAD_TOO_LARGE" }, { status: 413 });
  }
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { testId } = await params;

  let raw: unknown;
  try { raw = await request.json(); } catch { return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 }); }
  const parsed = notesSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "INVALID_NOTES" }, { status: 422 });

  const decision = await testMutationRateLimit.limit(`${user.id}:notes:${testId}:${parsed.data.questionId}`);
  if (!decision.success) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });

  const access = await questionAccess(testId, parsed.data.questionId, user.id);
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });

  try {
    const saved = await saveTrainingQuestionScratch(testId, parsed.data.questionId, parsed.data.notes);
    return NextResponse.json({ ok: true, bytes: saved.bytes }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof TrainingNoteStorageLimitError) {
      return NextResponse.json({ error: error.message }, { status: 413 });
    }
    return NextResponse.json({ error: "NOTES_TEMPORARILY_UNAVAILABLE" }, { status: 503 });
  }
}
