import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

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

export async function GET(request: NextRequest, { params }: { params: Promise<{ testId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { testId } = await params;
  const parsedQuestionId = questionIdSchema.safeParse(request.nextUrl.searchParams.get("questionId"));
  if (!parsedQuestionId.success) return NextResponse.json({ error: "INVALID_QUESTION" }, { status: 422 });

  const item = await prisma.trainingTestQuestion.findFirst({
    where: {
      testId,
      questionId: parsedQuestionId.data,
      test: { userId: user.id, status: "active", deliveryMode: "electronic", generationMode: { not: "mock" } },
    },
    select: { id: true },
  });
  if (!item) return NextResponse.json({ error: "QUESTION_NOT_FOUND" }, { status: 404 });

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

  const item = await prisma.trainingTestQuestion.findFirst({
    where: {
      testId,
      questionId: parsed.data.questionId,
      test: { userId: user.id, status: "active", deliveryMode: "electronic", generationMode: { not: "mock" } },
    },
    select: { id: true },
  });
  if (!item) return NextResponse.json({ error: "QUESTION_NOT_FOUND" }, { status: 404 });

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
