import { createHash, randomUUID } from "node:crypto";

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { ensureTrainingTestXp } from "@/lib/training-tests";
import { AUTOMATIC_ERROR_BOX_KEY } from "@/lib/automatic-error-box";
import { MOCK_TEST_DURATION_SECONDS, MOCK_TEST_QUESTION_COUNT, MOCK_TEST_SECTION_COUNT, MOCK_TEST_SECTION_QUESTIONS, MOCK_TEST_SUBJECTS, MOCK_TEST_SUBJECT_PER_SECTION, MOCK_TEST_SUBJECT_TOTALS } from "@/features/test-prep/model/mock-test-contract";

const permutation = z.array(z.number().int().min(0).max(3)).length(4).refine((values) => new Set(values).size === 4);
const schema = z.object({
  attemptId: z.string().uuid(),
  deviceId: z.string().uuid(),
  courseId: z.string().min(1).max(191),
  title: z.string().trim().min(1).max(180),
  subject: z.string().min(1).max(32),
  groupId: z.string().min(1).max(64),
  mode: z.enum(["training", "mock"]).default("training"),
  startedAt: z.string().datetime(),
  completedAt: z.string().datetime(),
  durationSeconds: z.number().int().min(60).max(36_000).nullable(),
  currentPosition: z.number().int().min(0).max(1_999),
  questions: z.array(z.object({ questionId: z.string().min(1).max(191), choiceOrder: permutation }).strict()).min(1).max(2_000),
  answers: z.array(z.object({
    questionId: z.string().min(1).max(191),
    selectedDisplayIndex: z.number().int().min(0).max(3),
    answeredAt: z.string().datetime(),
    responseTimeMs: z.number().int().min(0).max(86_400_000),
  }).strict()).max(2_000),
}).strict().refine((value) => value.questions.length === new Set(value.questions.map((question) => question.questionId)).size)
  .refine((value) => value.answers.length === new Set(value.answers.map((answer) => answer.questionId)).size)
  .refine((value) => value.answers.every((answer) => value.questions.some((question) => question.questionId === answer.questionId)))
  .refine((value) => value.answers.every((answer) => Date.parse(answer.answeredAt) >= Date.parse(value.startedAt) && Date.parse(answer.answeredAt) <= Date.parse(value.completedAt)));

class OfflineSyncConflict extends Error {
  constructor(readonly responseCode: "COURSE_ACCESS_REQUIRED" | "OFFLINE_QUESTION_SET_CHANGED") { super(responseCode); }
}

const completedTestSelect = {
  id: true,
  userId: true,
  courseId: true,
  title: true,
  status: true,
  questionCount: true,
  correctCount: true,
  wrongCount: true,
  unansweredCount: true,
  flaggedCount: true,
  elapsedSeconds: true,
  scorePercent: true,
  completedAt: true,
} as const;

function duplicateResponse() {
  return NextResponse.json({ error: "OFFLINE_ATTEMPT_ALREADY_EXISTS" }, { status: 409 });
}

function questionsMatchMode(questions: Array<{ id: string; lesson: { section: { curriculum: { courseId: string; subject: string; groupId: string } } } }>, attempt: z.infer<typeof schema>, mockGroupId: string | null) {
  if (questions.length !== attempt.questions.length) return false;
  if (attempt.mode !== "mock") return questions.every((question) => {
    const curriculum = question.lesson.section.curriculum;
    return curriculum.courseId === attempt.courseId && curriculum.subject === attempt.subject && curriculum.groupId === attempt.groupId;
  });

  if (!mockGroupId || attempt.groupId !== mockGroupId || questions.length !== MOCK_TEST_QUESTION_COUNT) return false;
  const counts = new Map<string, number>();
  const subjectByQuestionId = new Map<string, string>();
  for (const question of questions) {
    const curriculum = question.lesson.section.curriculum;
    if (curriculum.courseId !== attempt.courseId || curriculum.groupId !== mockGroupId || !MOCK_TEST_SUBJECTS.includes(curriculum.subject as typeof MOCK_TEST_SUBJECTS[number])) return false;
    counts.set(curriculum.subject, (counts.get(curriculum.subject) ?? 0) + 1);
    subjectByQuestionId.set(question.id, curriculum.subject);
  }
  const totalsMatch = MOCK_TEST_SUBJECTS.every((subject) => counts.get(subject) === MOCK_TEST_SUBJECT_TOTALS[subject]);
  if (!totalsMatch) return false;
  return Array.from({ length: MOCK_TEST_SECTION_COUNT }, (_, sectionIndex) => {
    const sectionQuestionIds = attempt.questions.slice(sectionIndex * MOCK_TEST_SECTION_QUESTIONS, (sectionIndex + 1) * MOCK_TEST_SECTION_QUESTIONS).map((item) => item.questionId);
    const sectionCounts = new Map<string, number>();
    for (const id of sectionQuestionIds) {
      const subject = subjectByQuestionId.get(id);
      if (subject) sectionCounts.set(subject, (sectionCounts.get(subject) ?? 0) + 1);
    }
    return sectionQuestionIds.length === MOCK_TEST_SECTION_QUESTIONS && MOCK_TEST_SUBJECTS.every((subject) => sectionCounts.get(subject) === MOCK_TEST_SUBJECT_PER_SECTION[subject]);
  }).every(Boolean);
}

export async function POST(request: NextRequest) {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > 8_000_000) return NextResponse.json({ error: "PAYLOAD_TOO_LARGE" }, { status: 413 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });

  let raw: unknown;
  try { raw = await request.json(); } catch { return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 }); }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "INVALID_OFFLINE_ATTEMPT" }, { status: 422 });
  const attempt = parsed.data;
  const existing = await prisma.trainingTest.findUnique({
    where: { offlineAttemptId: attempt.attemptId },
    select: completedTestSelect,
  });
  if (existing) {
    if (existing.userId !== user.id) return duplicateResponse();
    await ensureTrainingTestXp(user.id, existing);
    return NextResponse.json({ synced: true, duplicate: true, test: existing }, { headers: { "Cache-Control": "private, no-store" } });
  }

  const startedAt = new Date(attempt.startedAt);
  const completedAt = new Date(attempt.completedAt);
  if (completedAt < startedAt || startedAt.getTime() < Date.now() - 90 * 24 * 60 * 60 * 1000 || completedAt.getTime() > Date.now() + 5 * 60_000) {
    return NextResponse.json({ error: "INVALID_OFFLINE_ATTEMPT_TIME" }, { status: 422 });
  }

  const [activation, course, questions] = await Promise.all([
    prisma.activatedCourses.findFirst({ where: { userId: user.id, courseId: attempt.courseId, isActive: true }, select: { id: true } }),
    prisma.availableCourses.findFirst({ where: { id: attempt.courseId, isActive: true }, select: { id: true, mockTestCurriculumGroupId: true } }),
    prisma.practiceQuestion.findMany({
      where: { id: { in: attempt.questions.map((question) => question.questionId) }, isActive: true, lesson: { isVisibleInTests: true, section: { curriculum: { courseId: attempt.courseId, isVisible: true, hasLessons: true, hasOnlineTests: true } } } },
      select: {
        id: true,
        lessonId: true,
        lesson: { select: { section: { select: { curriculum: { select: { courseId: true, subject: true, groupId: true } } } } } },
      },
    }),
  ]);
  if (!activation || !course) return NextResponse.json({ error: "COURSE_ACCESS_REQUIRED" }, { status: 403 });
  if (!questionsMatchMode(questions, attempt, course?.mockTestCurriculumGroupId ?? null)) return NextResponse.json({ error: "OFFLINE_QUESTION_SET_CHANGED" }, { status: 409 });

  const itemById = new Map(attempt.questions.map((item, position) => [item.questionId, { ...item, position }] as const));
  const answerById = new Map(attempt.answers.map((answer) => [answer.questionId, answer] as const));
  const questionCount = attempt.questions.length;
  const testId = randomUUID().replaceAll("-", "");
  const elapsedSeconds = Math.max(0, Math.floor((completedAt.getTime() - startedAt.getTime()) / 1000));

  try {
    const test = await prisma.$transaction(async (tx) => {
      const [currentActivation, currentCourse, currentQuestions] = await Promise.all([
        tx.activatedCourses.findFirst({ where: { userId: user.id, courseId: attempt.courseId, isActive: true }, select: { id: true } }),
        tx.availableCourses.findFirst({ where: { id: attempt.courseId, isActive: true }, select: { id: true, mockTestCurriculumGroupId: true } }),
        tx.practiceQuestion.findMany({
          where: { id: { in: attempt.questions.map((question) => question.questionId) }, isActive: true, lesson: { isVisibleInTests: true, section: { curriculum: { courseId: attempt.courseId, isVisible: true, hasLessons: true, hasOnlineTests: true } } } },
          select: { id: true, correctOption: true, lessonId: true, lesson: { select: { section: { select: { curriculum: { select: { courseId: true, subject: true, groupId: true } } } } } } },
        }),
      ]);
      if (!currentActivation || !currentCourse) throw new OfflineSyncConflict("COURSE_ACCESS_REQUIRED");
      if (!questionsMatchMode(currentQuestions, attempt, currentCourse.mockTestCurriculumGroupId)) throw new OfflineSyncConflict("OFFLINE_QUESTION_SET_CHANGED");
      const currentQuestionById = new Map(currentQuestions.map((question) => [question.id, question] as const));
      const transactionCorrectCount = attempt.answers.reduce((count, answer) => {
        const item = itemById.get(answer.questionId)!;
        const question = currentQuestionById.get(answer.questionId)!;
        return count + (item.choiceOrder[answer.selectedDisplayIndex] === question.correctOption ? 1 : 0);
      }, 0);
      const transactionLessonIds = Array.from(new Set(currentQuestions.map((question) => question.lessonId)));
      const created = await tx.trainingTest.create({
        data: {
          id: testId,
          userId: user.id,
          courseId: attempt.courseId,
          title: attempt.title.replace(/\s+/g, " "),
          deliveryMode: "electronic",
          revealMode: "after_completion",
          contentGroupId: attempt.mode === "mock" ? attempt.groupId : null,
          status: "completed",
          generationMode: attempt.mode === "mock" ? "mock" : "custom",
          origin: "offline",
          offlineAttemptId: attempt.attemptId,
          offlineDeviceId: attempt.deviceId,
          selectedSubjects: attempt.mode === "mock" ? [...MOCK_TEST_SUBJECTS] : [attempt.subject],
          selectedLessonIds: transactionLessonIds,
          selectedSubjectCount: attempt.mode === "mock" ? MOCK_TEST_SUBJECTS.length : 1,
          selectedLessonCount: transactionLessonIds.length,
          shuffleQuestions: true,
          shuffleChoices: true,
          questionCount,
          currentPosition: Math.min(attempt.currentPosition, questionCount - 1),
          answeredCount: answerById.size,
          correctCount: transactionCorrectCount,
          wrongCount: answerById.size - transactionCorrectCount,
          unansweredCount: questionCount - answerById.size,
          scorePercent: questionCount ? (transactionCorrectCount / questionCount) * 100 : 0,
          elapsedSeconds: attempt.durationSeconds ? Math.min(elapsedSeconds, attempt.durationSeconds) : elapsedSeconds,
          durationSeconds: attempt.mode === "mock" ? MOCK_TEST_DURATION_SECONDS : attempt.durationSeconds,
          startedAt,
          completedAt,
          lastActivityAt: completedAt,
        },
      });

      await tx.trainingTestQuestion.createMany({
        data: attempt.questions.map((item, position) => ({
          testId: created.id,
          questionId: item.questionId,
          position,
          choiceOrder: item.choiceOrder,
          visitedAt: position <= attempt.currentPosition ? completedAt : null,
        })),
      });

      if (attempt.answers.length) {
        const answerRows = attempt.answers.map((answer) => {
          const item = itemById.get(answer.questionId)!;
          const question = currentQuestionById.get(answer.questionId)!;
          const selectedOption = item.choiceOrder[answer.selectedDisplayIndex];
          const requestId = createHash("sha256").update(`${attempt.attemptId}:${answer.questionId}`).digest("hex");
          return {
            testId: created.id,
            userId: user.id,
            questionId: answer.questionId,
            selectedOption,
            isCorrect: selectedOption === question.correctOption,
            clientAnsweredAt: new Date(answer.answeredAt),
            responseTimeMs: answer.responseTimeMs,
            requestId,
          };
        });
        await tx.trainingTestAnswerMutation.createMany({ data: answerRows });
        await tx.trainingTestAnswer.createMany({
          data: answerRows.map(({ testId: answerTestId, userId: answerUserId, questionId, selectedOption, isCorrect, clientAnsweredAt, responseTimeMs }) => ({
            testId: answerTestId,
            userId: answerUserId,
            questionId,
            selectedOption,
            isCorrect,
            clientAnsweredAt,
            responseTimeMs,
            selectedOptionExact: true,
          })),
        });
        const wrongQuestionIds = answerRows.filter((answer) => !answer.isCorrect).map((answer) => answer.questionId);
        if (wrongQuestionIds.length) {
          const errorBox = await tx.reviewBox.upsert({
            where: { userId_name: { userId: user.id, name: AUTOMATIC_ERROR_BOX_KEY } },
            create: { userId: user.id, name: AUTOMATIC_ERROR_BOX_KEY },
            update: { updatedAt: completedAt },
            select: { id: true },
          });
          await tx.reviewBoxQuestion.createMany({
            data: wrongQuestionIds.map((questionId) => ({ reviewBoxId: errorBox.id, questionId })),
            skipDuplicates: true,
          });
        }
      }

      return tx.trainingTest.findUniqueOrThrow({
        where: { id: created.id },
        select: { id: true, courseId: true, title: true, status: true, questionCount: true, correctCount: true, wrongCount: true, unansweredCount: true, flaggedCount: true, elapsedSeconds: true, scorePercent: true, completedAt: true },
      });
    }, { isolationLevel: "Serializable" });
    await ensureTrainingTestXp(user.id, test);
    return NextResponse.json({ synced: true, duplicate: false, test }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof OfflineSyncConflict) {
      return NextResponse.json({ error: error.responseCode }, { status: error.responseCode === "COURSE_ACCESS_REQUIRED" ? 403 : 409, headers: { "Cache-Control": "no-store" } });
    }
    const duplicate = await prisma.trainingTest.findUnique({ where: { offlineAttemptId: attempt.attemptId }, select: completedTestSelect }).catch(() => null);
    if (duplicate) {
      if (duplicate.userId !== user.id) return duplicateResponse();
      await ensureTrainingTestXp(user.id, duplicate);
      return NextResponse.json({ synced: true, duplicate: true, test: duplicate }, { headers: { "Cache-Control": "private, no-store" } });
    }
    console.error("Offline test synchronization failed", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json({ error: "OFFLINE_SYNC_FAILED" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
