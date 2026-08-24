import "server-only";

import { randomInt } from "node:crypto";

import prisma from "@/lib/prisma";
import type { CurrentUser } from "@/lib/auth";
import type { TestPrepSubjectKey } from "@/lib/test-prep";

export const TRAINING_TEST_MAX_QUESTIONS = 2000;
export const TRAINING_TEST_WINDOW_RADIUS = 5;

export type RevealMode = "immediate" | "after_completion";
export type TrainingTestSubject = TestPrepSubjectKey;

export type TrainingSessionSnapshot = {
  id: string;
  title: string;
  status: "active" | "completed" | "abandoned";
  revealMode: RevealMode;
  deliveryMode: "electronic" | "paper";
  questionCount: number;
  currentPosition: number;
  startedAt: string;
  completedAt: string | null;
  elapsedSeconds: number;
  durationSeconds: number | null;
  expiresAt: string | null;
  scorePercent: number | null;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  flaggedCount: number;
  questionIds: string[];
  flags: Record<string, boolean>;
  answers: Record<
    string,
    {
      selectedDisplayIndex: number;
      clientAnsweredAt: string;
      isCorrect?: boolean;
      correctDisplayIndex?: number;
    }
  >;
};

export type TrainingQuestionPayload = {
  id: string;
  position: number;
  prompt: string;
  options: string[];
  imageUrl: string | null;
  hasExplanation: boolean;
  isFlagged: boolean;
  selectedDisplayIndex: number | null;
  feedback?: {
    isCorrect: boolean;
    correctDisplayIndex: number;
  };
};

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
  const allowed = new Set<TrainingTestSubject>(["math", "physics", "chemistry", "biology"]);
  return Array.from(
    new Set(
      value
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter((item): item is TrainingTestSubject => allowed.has(item as TrainingTestSubject)),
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
        .filter((item) => Boolean(item) && item.length <= 191 && /^[A-Za-z0-9_-]+$/.test(item)),
    ),
  ).slice(0, max);
}

export function buildAutomaticTestTitle(subjects: TrainingTestSubject[], locale = "ar") {
  const arNames: Record<TrainingTestSubject, string> = {
    math: "الرياضيات",
    physics: "الفيزياء",
    chemistry: "الكيمياء",
    biology: "الأحياء",
  };
  const enNames: Record<TrainingTestSubject, string> = {
    math: "Math",
    physics: "Physics",
    chemistry: "Chemistry",
    biology: "Biology",
  };
  const now = new Date();

  if (locale.toLowerCase().startsWith("ar")) {
    const names = subjects.map((subject) => arNames[subject]);
    const subjectText =
      names.length <= 1 ? names[0] ?? "المحتوى المحدد" : `${names.slice(0, -1).join("، ")} و${names.at(-1)}`;
    const date = new Intl.DateTimeFormat("ar-SA-u-ca-gregory", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(now);
    return `اختبار في ${subjectText} بتاريخ ${date}`;
  }

  const names = subjects.map((subject) => enNames[subject]);
  const subjectText = new Intl.ListFormat("en", { style: "long", type: "conjunction" }).format(names);
  const date = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(now);
  return `Test in ${subjectText || "selected content"} — ${date}`;
}


export type CompletedTrainingTest = {
  id: string;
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
    },
  });
  if (!test) return null;
  if (test.status === "completed") {
    return prisma.trainingTest.findUnique({ where: { id: test.id }, select: completedTrainingTestSelect });
  }
  if (test.status !== "active") return null;
  if (!force && (!test.expiresAt || test.expiresAt.getTime() > now.getTime())) return null;

  const completedAt = !force && test.expiresAt && test.expiresAt.getTime() <= now.getTime()
    ? test.expiresAt
    : now;

  const completed = await prisma.$transaction(async (tx) => {
    const claimed = await tx.trainingTest.updateMany({
      where: { id: test.id, userId, status: "active" },
      data: { status: "completed", completedAt, lastActivityAt: completedAt },
    });
    if (!claimed.count) return null;

    const [correctCount, answeredCount, flaggedCount] = await Promise.all([
      tx.trainingTestAnswer.count({ where: { testId: test.id, isCorrect: true } }),
      tx.trainingTestAnswer.count({ where: { testId: test.id } }),
      tx.trainingTestQuestion.count({ where: { testId: test.id, isFlagged: true } }),
    ]);
    const wrongCount = Math.max(0, answeredCount - correctCount);
    const unansweredCount = Math.max(0, test.questionCount - answeredCount);
    const scorePercent = test.questionCount ? (correctCount / test.questionCount) * 100 : 0;
    const rawElapsed = Math.max(0, Math.floor((completedAt.getTime() - test.startedAt.getTime()) / 1000));
    const elapsedSeconds = test.durationSeconds ? Math.min(test.durationSeconds, rawElapsed) : rawElapsed;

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

  if (completed) return completed;
  return prisma.trainingTest.findFirst({
    where: { id: test.id, userId, status: "completed" },
    select: completedTrainingTestSelect,
  });
}

export async function finalizeExpiredTrainingTests(userId: string, courseId?: string | null) {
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
  await Promise.all(expired.map((test) => finalizeTrainingTest({ testId: test.id, userId, now })));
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
  const test = await prisma.trainingTest.findFirst({
    where: { id: testId, userId: user.id },
    select: {
      id: true,
      title: true,
      status: true,
      revealMode: true,
      deliveryMode: true,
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

  const itemsByQuestion = new Map(test.items.map((item) => [item.questionId, item] as const));
  const revealFeedback = test.status === "completed" || test.revealMode === "immediate";
  const answers: TrainingSessionSnapshot["answers"] = {};

  for (const answer of test.answers) {
    const item = itemsByQuestion.get(answer.questionId);
    if (!item) continue;
    const order = safeChoiceOrder(item.choiceOrder);
    const selectedDisplayIndex = order.indexOf(answer.selectedOption);
    const payload: TrainingSessionSnapshot["answers"][string] = {
      selectedDisplayIndex: selectedDisplayIndex >= 0 ? selectedDisplayIndex : 0,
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
    questionCount: test.questionCount,
    currentPosition: Math.min(Math.max(test.currentPosition, 0), Math.max(test.questionCount - 1, 0)),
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
    questionIds: test.items.map((item) => item.questionId),
    flags: Object.fromEntries(test.items.map((item) => [item.questionId, item.isFlagged])),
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
  const test = await prisma.trainingTest.findFirst({
    where: { id: testId, userId },
    select: {
      id: true,
      status: true,
      revealMode: true,
      expiresAt: true,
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
              optionA: true,
              optionB: true,
              optionC: true,
              optionD: true,
              correctOption: true,
              imageMimeType: true,
              explanationYoutubeVideoId: true,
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

  const expired = test.status === "active" && Boolean(test.expiresAt && test.expiresAt.getTime() <= Date.now());
  if (expired) await finalizeTrainingTest({ testId: test.id, userId });

  const answers = new Map(test.answers.map((answer) => [answer.questionId, answer] as const));
  const revealFeedback = test.status === "completed" || expired || test.revealMode === "immediate";

  return test.items.map((item) => {
    const canonical = [
      item.question.optionA,
      item.question.optionB,
      item.question.optionC,
      item.question.optionD,
    ];
    const order = safeChoiceOrder(item.choiceOrder);
    const answer = answers.get(item.questionId);
    const selectedDisplayIndex = answer ? order.indexOf(answer.selectedOption) : -1;
    const correctDisplayIndex = order.indexOf(item.question.correctOption);
    const payload: TrainingQuestionPayload = {
      id: item.questionId,
      position: item.position,
      prompt: item.question.prompt,
      options: order.map((canonicalIndex) => canonical[canonicalIndex] ?? ""),
      imageUrl: item.question.imageMimeType
        ? `/api/tests/training/${test.id}/questions/${item.question.id}/image?v=${item.question.updatedAt.getTime()}`
        : null,
      hasExplanation: Boolean(item.question.explanationYoutubeVideoId),
      isFlagged: item.isFlagged,
      selectedDisplayIndex: selectedDisplayIndex >= 0 ? selectedDisplayIndex : null,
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
