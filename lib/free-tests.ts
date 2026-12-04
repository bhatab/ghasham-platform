import "server-only";

import { createHmac, randomInt } from "crypto";

import type { TestPrepSubjectKey } from "@/features/test-prep/model/content-contract";
import type { FreeTestSourceContent, PublicFreeQuestion } from "@/features/free-content/types";
import {
  MOCK_TEST_DURATION_SECONDS,
  MOCK_TEST_SUBJECT_TOTALS,
  MOCK_TEST_SUBJECTS,
} from "@/features/test-prep/model/mock-test-contract";
import prisma from "@/lib/prisma";

export type { FreeTestSourceContent, PublicFreeQuestion } from "@/features/free-content/types";

type InternalQuestion = {
  ref: string;
  questionId: string;
  lessonId: string;
  lessonTitle: string;
  prompt: string;
  options: string[];
  correctOption: number;
  subject: TestPrepSubjectKey;
  hasImage: boolean;
  hasExplanation: boolean;
};

type FreeAnswerInput = {
  ref: string;
  choiceTokens: string[];
  selectedChoiceToken: string | null;
};

function shuffle<T>(items: T[]) {
  const next = [...items];
  for (let index = next.length - 1; index > 0; index -= 1) {
    const target = randomInt(index + 1);
    [next[index], next[target]] = [next[target]!, next[index]!];
  }
  return next;
}

function tokenSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET is required");
  return secret;
}

function choiceToken(sourceId: string, questionId: string, optionIndex: number) {
  return createHmac("sha256", tokenSecret())
    .update(`free-test-choice:v1:${sourceId}:${questionId}:${optionIndex}`)
    .digest("base64url")
    .slice(0, 32);
}

function optionForToken(sourceId: string, questionId: string, token: string) {
  if (!token || token.length > 64) return null;
  for (let optionIndex = 0; optionIndex < 4; optionIndex += 1) {
    if (choiceToken(sourceId, questionId, optionIndex) === token) return optionIndex;
  }
  return null;
}

function validatedDisplayOrder(sourceId: string, questionId: string, tokens: string[]) {
  if (!Array.isArray(tokens) || tokens.length !== 4) return null;
  const order = tokens.map((token) => optionForToken(sourceId, questionId, token));
  if (order.some((value) => value === null)) return null;
  const numeric = order as number[];
  if (new Set(numeric).size !== 4) return null;
  return numeric;
}

function toPublicQuestion(sourceId: string, question: InternalQuestion, shouldShuffleChoices: boolean): PublicFreeQuestion {
  const order = shouldShuffleChoices ? shuffle([0, 1, 2, 3]) : [0, 1, 2, 3];
  return {
    ref: question.ref,
    questionId: question.questionId,
    prompt: question.prompt,
    options: order.map((index) => question.options[index]!),
    choiceTokens: order.map((index) => choiceToken(sourceId, question.questionId, index)),
    subject: question.subject,
    lesson: { id: question.lessonId, title: question.lessonTitle, subject: question.subject },
    imageUrl: question.hasImage
      ? `/api/free-content/tests/${encodeURIComponent(sourceId)}/questions/${encodeURIComponent(question.questionId)}/image`
      : null,
    hasExplanation: question.hasExplanation,
  };
}

async function getVisibleSource(sourceId: string) {
  return prisma.freeTestSource.findFirst({
    where: { id: sourceId, isVisible: true, kind: "course_curriculum" },
    select: {
      id: true,
      title: true,
      courseId: true,
      curriculumGroupId: true,
      trainingEnabled: true,
      mockEnabled: true,
    },
  });
}

export async function getFreeTestSourceContent(sourceId: string): Promise<FreeTestSourceContent | null> {
  const source = await getVisibleSource(sourceId);
  if (!source?.courseId || !source.curriculumGroupId) return null;

  const curricula = await prisma.curriculum.findMany({
    where: {
      courseId: source.courseId,
      groupId: source.curriculumGroupId,
      isVisible: true,
      hasLessons: true,
      hasOnlineTests: true,
    },
    orderBy: [{ sortOrder: "asc" }, { subject: "asc" }],
    select: {
      id: true,
      subject: true,
      sections: {
        orderBy: { sortOrder: "asc" },
        select: {
          title: true,
          lessons: {
            where: { isVisibleInTests: true },
            orderBy: { sortOrder: "asc" },
            select: {
              id: true,
              title: true,
              _count: { select: { practiceQuestions: { where: { isActive: true } } } },
            },
          },
        },
      },
    },
  });

  const subjects = curricula
    .map((curriculum) => ({
      key: curriculum.subject as TestPrepSubjectKey,
      curriculumId: curriculum.id,
      lessons: curriculum.sections.flatMap((section) =>
        section.lessons.map((lesson) => ({
          id: lesson.id,
          title: lesson.title,
          sectionTitle: section.title,
          questionCount: lesson._count.practiceQuestions,
        })),
      ),
    }))
    .filter((subject) => subject.lessons.length > 0);

  return {
    id: source.id,
    title: source.title,
    trainingEnabled: source.trainingEnabled,
    mockEnabled: source.mockEnabled,
    subjects,
  };
}

async function getQuestionPool(sourceId: string): Promise<{
  source: Awaited<ReturnType<typeof getVisibleSource>>;
  questions: InternalQuestion[];
}> {
  const source = await getVisibleSource(sourceId);
  if (!source?.courseId || !source.curriculumGroupId) return { source, questions: [] };

  const rows = await prisma.practiceQuestion.findMany({
    where: {
      isActive: true,
      lesson: {
        isVisibleInTests: true,
        section: {
          curriculum: {
            courseId: source.courseId,
            groupId: source.curriculumGroupId,
            isVisible: true,
            hasLessons: true,
            hasOnlineTests: true,
          },
        },
      },
    },
    orderBy: [{ lessonId: "asc" }, { sortOrder: "asc" }, { id: "asc" }],
    select: {
      id: true,
      lessonId: true,
      prompt: true,
      optionA: true,
      optionB: true,
      optionC: true,
      optionD: true,
      correctOption: true,
      imageMimeType: true,
      lesson: {
        select: {
          title: true,
          section: { select: { curriculum: { select: { subject: true } } } },
        },
      },
      _count: { select: { explanationVideos: true } },
    },
  });

  return {
    source,
    questions: rows.map((row) => ({
      ref: `course:${row.id}`,
      questionId: row.id,
      lessonId: row.lessonId,
      lessonTitle: row.lesson.title,
      prompt: row.prompt,
      options: [row.optionA, row.optionB, row.optionC, row.optionD],
      correctOption: row.correctOption,
      subject: row.lesson.section.curriculum.subject as TestPrepSubjectKey,
      hasImage: Boolean(row.imageMimeType),
      hasExplanation: row._count.explanationVideos > 0,
    })),
  };
}

export async function freeQuestionBelongsToSource(sourceId: string, questionId: string) {
  const source = await getVisibleSource(sourceId);
  if (!source?.courseId || !source.curriculumGroupId) return false;
  const question = await prisma.practiceQuestion.findFirst({
    where: {
      id: questionId,
      isActive: true,
      lesson: {
        isVisibleInTests: true,
        section: {
          curriculum: {
            courseId: source.courseId,
            groupId: source.curriculumGroupId,
            isVisible: true,
            hasLessons: true,
            hasOnlineTests: true,
          },
        },
      },
    },
    select: { id: true },
  });
  return Boolean(question);
}

export async function buildFreeTest(input: {
  sourceId: string;
  mode: "training" | "mock";
  subjectKeys?: string[];
  lessonIds?: string[];
  questionCount?: number;
  shuffleQuestions?: boolean;
  shuffleChoices?: boolean;
  durationMinutes?: number | null;
}) {
  const { source, questions } = await getQuestionPool(input.sourceId);
  if (!source) return { ok: false as const, error: "SOURCE_NOT_FOUND" };
  if (input.mode === "training" && !source.trainingEnabled) return { ok: false as const, error: "MODE_DISABLED" };
  if (input.mode === "mock" && !source.mockEnabled) return { ok: false as const, error: "MODE_DISABLED" };

  if (input.mode === "mock") {
    const selected: InternalQuestion[] = [];
    for (const subject of MOCK_TEST_SUBJECTS) {
      const candidates = shuffle(questions.filter((question) => question.subject === subject));
      const required = MOCK_TEST_SUBJECT_TOTALS[subject];
      if (candidates.length < required) {
        return { ok: false as const, error: "INSUFFICIENT_MOCK_QUESTIONS", subject, required, available: candidates.length };
      }
      selected.push(...candidates.slice(0, required));
    }

    const bySubject = new Map(MOCK_TEST_SUBJECTS.map((subject) => [subject, shuffle(selected.filter((question) => question.subject === subject))]));
    const ordered: InternalQuestion[] = [];
    for (let section = 0; section < 5; section += 1) {
      const sectionQuestions = [
        ...(bySubject.get("math") ?? []).slice(section * 6, section * 6 + 6),
        ...(bySubject.get("physics") ?? []).slice(section * 6, section * 6 + 6),
        ...(bySubject.get("chemistry") ?? []).slice(section * 5, section * 5 + 5),
        ...(bySubject.get("biology") ?? []).slice(section * 5, section * 5 + 5),
      ];
      ordered.push(...shuffle(sectionQuestions));
    }
    return {
      ok: true as const,
      durationSeconds: MOCK_TEST_DURATION_SECONDS,
      questions: ordered.map((question) => toPublicQuestion(input.sourceId, question, Boolean(input.shuffleChoices))),
    };
  }

  const subjects = new Set((input.subjectKeys ?? []).filter((key): key is TestPrepSubjectKey => (MOCK_TEST_SUBJECTS as readonly string[]).includes(key)));
  const lessons = new Set((input.lessonIds ?? []).filter((id) => typeof id === "string" && id.length <= 191));
  const filtered = questions.filter((question) =>
    (subjects.size === 0 || subjects.has(question.subject))
    && (lessons.size === 0 || lessons.has(question.lessonId)),
  );
  if (!filtered.length) return { ok: false as const, error: "NO_QUESTIONS" };

  const customCount = typeof input.questionCount === "number" && Number.isFinite(input.questionCount);
  const requested = customCount
    ? Math.max(1, Math.min(100, Math.trunc(input.questionCount!)))
    : Math.min(100, filtered.length);
  const forceShuffle = customCount;
  const effectiveShuffleQuestions = forceShuffle || Boolean(input.shuffleQuestions);
  const effectiveShuffleChoices = forceShuffle || Boolean(input.shuffleChoices);
  const pool = effectiveShuffleQuestions ? shuffle(filtered) : [...filtered];
  const chosen = pool.slice(0, Math.min(requested, pool.length));
  const durationMinutes = input.durationMinutes === null || input.durationMinutes === undefined
    ? null
    : Math.max(1, Math.min(600, Number(input.durationMinutes) || 1));

  return {
    ok: true as const,
    durationSeconds: durationMinutes === null ? null : Math.round(durationMinutes * 60),
    questions: chosen.map((question) => toPublicQuestion(input.sourceId, question, effectiveShuffleChoices)),
  };
}

export async function checkFreeAnswer(input: FreeAnswerInput & { sourceId: string }) {
  const { source, questions } = await getQuestionPool(input.sourceId);
  if (!source) return { ok: false as const, error: "SOURCE_NOT_FOUND" };
  const question = questions.find((row) => row.ref === input.ref);
  if (!question) return { ok: false as const, error: "QUESTION_NOT_FOUND" };
  const order = validatedDisplayOrder(input.sourceId, question.questionId, input.choiceTokens);
  if (!order) return { ok: false as const, error: "INVALID_CHOICE_ORDER" };
  const selectedOption = input.selectedChoiceToken === null ? null : optionForToken(input.sourceId, question.questionId, input.selectedChoiceToken);
  if (selectedOption === null && input.selectedChoiceToken !== null) return { ok: false as const, error: "INVALID_CHOICE" };
  return {
    ok: true as const,
    isCorrect: selectedOption === question.correctOption,
    correctDisplayIndex: order.indexOf(question.correctOption),
  };
}

export async function gradeFreeTest(
  sourceId: string,
  answers: FreeAnswerInput[],
  options?: { elapsedSeconds?: number; flaggedRefs?: string[] },
) {
  const { source, questions } = await getQuestionPool(sourceId);
  if (!source) return { ok: false as const, error: "SOURCE_NOT_FOUND" };
  const allowed = new Map(questions.map((question) => [question.ref, question]));
  const flagged = new Set((options?.flaggedRefs ?? []).slice(0, 150));
  const seen = new Set<string>();
  const items = [] as Array<{
    ref: string;
    questionId: string;
    position: number;
    prompt: string;
    options: string[];
    selectedDisplayIndex: number | null;
    correctDisplayIndex: number;
    isCorrect: boolean;
    status: "correct" | "wrong" | "unanswered";
    isFlagged: boolean;
    lesson: { id: string; title: string; subject: TestPrepSubjectKey };
  }>;

  for (const answer of answers.slice(0, 150)) {
    if (seen.has(answer.ref)) continue;
    const question = allowed.get(answer.ref);
    if (!question) continue;
    const order = validatedDisplayOrder(sourceId, question.questionId, answer.choiceTokens);
    if (!order) continue;
    seen.add(answer.ref);
    const selectedDisplayIndex = answer.selectedChoiceToken === null ? null : answer.choiceTokens.indexOf(answer.selectedChoiceToken);
    const selectedOption = selectedDisplayIndex !== null && selectedDisplayIndex >= 0 ? order[selectedDisplayIndex]! : null;
    const correctDisplayIndex = order.indexOf(question.correctOption);
    const status = selectedOption === null
      ? "unanswered" as const
      : selectedOption === question.correctOption
        ? "correct" as const
        : "wrong" as const;
    items.push({
      ref: answer.ref,
      questionId: question.questionId,
      position: items.length,
      prompt: question.prompt,
      options: order.map((optionIndex) => question.options[optionIndex]!),
      selectedDisplayIndex: selectedDisplayIndex !== null && selectedDisplayIndex >= 0 ? selectedDisplayIndex : null,
      correctDisplayIndex,
      isCorrect: status === "correct",
      status,
      isFlagged: flagged.has(answer.ref),
      lesson: { id: question.lessonId, title: question.lessonTitle, subject: question.subject },
    });
  }

  const correctCount = items.filter((item) => item.status === "correct").length;
  const answeredCount = items.filter((item) => item.selectedDisplayIndex !== null).length;
  const questionCount = items.length;
  const wrongCount = items.filter((item) => item.status === "wrong").length;
  const unansweredCount = questionCount - answeredCount;
  const scorePercent = questionCount ? Math.round((correctCount / questionCount) * 100) : 0;
  const elapsedSeconds = Math.max(0, Math.min(24 * 60 * 60, Math.trunc(options?.elapsedSeconds ?? 0)));

  const lessonMap = new Map<string, { id: string; title: string; subject: TestPrepSubjectKey; correct: number; total: number }>();
  for (const item of items) {
    const current = lessonMap.get(item.lesson.id) ?? { ...item.lesson, correct: 0, total: 0 };
    current.total += 1;
    if (item.status === "correct") current.correct += 1;
    lessonMap.set(item.lesson.id, current);
  }
  const lessons = Array.from(lessonMap.values()).map((lesson) => ({
    ...lesson,
    accuracy: lesson.total ? Math.round((lesson.correct / lesson.total) * 100) : 0,
  }));

  const result = {
    title: source.title,
    questionCount,
    correctCount,
    wrongCount,
    unansweredCount,
    flaggedCount: items.filter((item) => item.isFlagged).length,
    scorePercent,
    elapsedSeconds,
  };

  return {
    ok: true as const,
    correctCount,
    answeredCount,
    questionCount,
    scorePercent,
    result,
    details: {
      test: { ...result, id: `free-${source.id}`, completedAt: new Date().toISOString() },
      questions: items.map((item) => ({
        id: item.questionId,
        position: item.position,
        prompt: item.prompt,
        options: item.options,
        selectedDisplayIndex: item.selectedDisplayIndex,
        correctDisplayIndex: item.correctDisplayIndex,
        status: item.status,
        responseTimeMs: null,
        isFlagged: item.isFlagged,
        lesson: item.lesson,
      })),
      lessons,
    },
  };
}
