import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth";
import { getSelectedCourse } from "@/lib/courses";
import { apiError, parseJsonBody } from "@/lib/http/api";
import { logEvent } from "@/lib/logger";
import { errorReportRateLimit } from "@/lib/ratelimit";
import prisma from "@/lib/prisma";

const schema = z.object({ questionId: z.string().trim().min(1).max(191).regex(/^[A-Za-z0-9_-]+$/), note: z.string().trim().min(1).max(1000) }).strict();

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return apiError("UNAUTHORIZED", 401);
  const rate = await errorReportRateLimit.limit(`question-report:${user.id}`);
  if (!rate.success) return apiError("RATE_LIMITED", 429);
  const parsed = await parseJsonBody(request, schema);
  if (!parsed.ok) return parsed.response;
  const { selectedCourse } = await getSelectedCourse(user);
  if (!selectedCourse) return apiError("NO_ACTIVE_COURSE", 403);
  const question = await prisma.practiceQuestion.findFirst({
    where: { id: parsed.data.questionId, lesson: { section: { curriculum: { courseId: selectedCourse.id } } } },
    select: { id: true },
  });
  if (!question) return apiError("QUESTION_NOT_FOUND", 404);
  await logEvent("STUDENT_QUESTION_REPORTED", { userId: user.id, questionId: question.id, note: parsed.data.note });
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
