import "server-only";

import prisma from "@/lib/prisma";

export type AnalyticsRangeDays = 7 | 14 | 30 | 60;
export type SubjectKey = "math" | "physics" | "chemistry" | "biology";
export type LessonStatus = "strong" | "steady" | "needs_work" | "insufficient";

export type LessonPerformance = {
  id: string;
  title: string;
  subject: SubjectKey;
  curriculumId: string;
  curriculumName: string;
  sectionId: string;
  sectionTitle: string;
  attempts: number;
  correct: number;
  accuracy: number;
  previousAccuracy: number | null;
  trend: number | null;
  status: LessonStatus;
};

export type SubjectPerformance = {
  subject: SubjectKey;
  attempts: number;
  correct: number;
  accuracy: number;
  previousAccuracy: number | null;
  trend: number | null;
  repeatedMistakes: number;
};

export type CurriculumLessonPerformance = {
  id: string;
  title: string;
  attempts: number;
  correct: number;
  accuracy: number | null;
  status: LessonStatus;
};

export type CurriculumSectionPerformance = {
  id: string;
  title: string;
  attempts: number;
  correct: number;
  accuracy: number | null;
  status: LessonStatus;
  lessons: CurriculumLessonPerformance[];
};

export type CurriculumPerformance = {
  id: string;
  name: string;
  subject: SubjectKey;
  attempts: number;
  correct: number;
  accuracy: number | null;
  status: LessonStatus;
  sections: CurriculumSectionPerformance[];
};

export type StudentAnalyticsOptions = {
  includeCurricula?: boolean;
  includeRepeatedQuestionDetails?: boolean;
};

export type StudentAnalytics = {
  generatedAt: string;
  rangeDays: AnalyticsRangeDays;
  completedTests: number;
  answeredQuestions: number;
  correctAnswers: number;
  accuracy: number;
  averageScore: number | null;
  previousAverageScore: number | null;
  scoreTrend: number | null;
  averageResponseSeconds: number | null;
  activeDays: number;
  strengths: LessonPerformance[];
  focusLessons: LessonPerformance[];
  lessons: LessonPerformance[];
  subjects: SubjectPerformance[];
  curricula: CurriculumPerformance[];
  repeatedMistakes: Array<{
    questionId: string;
    lessonId: string;
    lessonTitle: string;
    sectionTitle: string;
    subject: SubjectKey;
    prompt: string;
    options: [string, string, string, string];
    correctOption: number;
    hasImage: boolean;
    wrongCount: number;
    lastWrongAt: string;
  }>;
  recentTests: Array<{
    id: string;
    title: string;
    scorePercent: number;
    completedAt: string;
    questionCount: number;
  }>;
  topRepeatedSubject: SubjectKey | null;
  topRepeatedLesson: string | null;
};

type Accumulator = {
  id: string;
  title: string;
  subject: SubjectKey;
  curriculumId: string;
  curriculumName: string;
  sectionId: string;
  sectionTitle: string;
  attempts: number;
  correct: number;
  previousAttempts: number;
  previousCorrect: number;
};

type RepeatedMistakeAccumulator = {
  questionId: string;
  lessonId: string;
  lessonTitle: string;
  sectionTitle: string;
  subject: SubjectKey;
  prompt: string;
  wrongCount: number;
  lastWrongAt: string;
};

const DAY_MS = 86_400_000;
const VALID_RANGES = new Set<AnalyticsRangeDays>([7, 14, 30, 60]);

export function normalizeAnalyticsRange(value: unknown): AnalyticsRangeDays {
  const parsed = Number(value);
  return VALID_RANGES.has(parsed as AnalyticsRangeDays) ? parsed as AnalyticsRangeDays : 14;
}

function percent(correct: number, attempts: number) {
  return attempts > 0 ? Math.round((correct / attempts) * 1000) / 10 : 0;
}

function avg(values: number[]) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}

function statusFor(accuracy: number, attempts: number): LessonStatus {
  if (attempts < 3) return "insufficient";
  if (accuracy >= 82) return "strong";
  if (accuracy >= 65) return "steady";
  return "needs_work";
}

function finalize(acc: Accumulator): LessonPerformance {
  const accuracy = percent(acc.correct, acc.attempts);
  const previousAccuracy = acc.previousAttempts ? percent(acc.previousCorrect, acc.previousAttempts) : null;
  return {
    id: acc.id,
    title: acc.title,
    subject: acc.subject,
    curriculumId: acc.curriculumId,
    curriculumName: acc.curriculumName,
    sectionId: acc.sectionId,
    sectionTitle: acc.sectionTitle,
    attempts: acc.attempts,
    correct: acc.correct,
    accuracy,
    previousAccuracy,
    trend: previousAccuracy === null ? null : Math.round((accuracy - previousAccuracy) * 10) / 10,
    status: statusFor(accuracy, acc.attempts),
  };
}

export async function getStudentAnalytics(
  userId: string,
  courseId?: string | null,
  requestedRange: AnalyticsRangeDays = 14,
  options: StudentAnalyticsOptions = {},
): Promise<StudentAnalytics> {
  const rangeDays = normalizeAnalyticsRange(requestedRange);
  const now = new Date();
  const currentStart = new Date(now.getTime() - rangeDays * DAY_MS);
  const previousStart = new Date(now.getTime() - rangeDays * 2 * DAY_MS);
  const baseWhere = {
    userId,
    status: "completed" as const,
    generationMode: { not: "mock" },
    ...(courseId ? { courseId } : {}),
  };

  const curriculumStructure = options.includeCurricula && courseId
    ? await prisma.curriculum.findMany({
        where: { courseId, isVisible: true },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        select: {
          id: true,
          name: true,
          subject: true,
          sections: {
            orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
            select: {
              id: true,
              title: true,
              lessons: {
                orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
                select: { id: true, title: true },
              },
            },
          },
        },
      })
    : [];

  const [tests, answers] = await Promise.all([
    prisma.trainingTest.findMany({
      where: { ...baseWhere, completedAt: { gte: previousStart } },
      orderBy: { completedAt: "desc" },
      select: { id: true, title: true, questionCount: true, scorePercent: true, completedAt: true },
    }),
    prisma.trainingTestAnswer.findMany({
      where: {
        userId,
        answeredAt: { gte: previousStart },
        test: { is: { ...baseWhere, completedAt: { gte: previousStart } } },
      },
      select: {
        questionId: true,
        isCorrect: true,
        responseTimeMs: true,
        answeredAt: true,
        question: {
          select: {
            prompt: true,
            lesson: {
              select: {
                id: true,
                title: true,
                section: {
                  select: {
                    id: true,
                    title: true,
                    curriculum: { select: { id: true, name: true, subject: true } },
                  },
                },
              },
            },
          },
        },
      },
    }),
  ]);

  const lessonMap = new Map<string, Accumulator>();
  const subjectMap = new Map<SubjectKey, Accumulator>();
  const errorMap = new Map<string, RepeatedMistakeAccumulator>();
  const responseTimes: number[] = [];
  const currentScores: number[] = [];
  const previousScores: number[] = [];
  const activeDays = new Set<string>();
  let currentAnswered = 0;
  let currentCorrect = 0;

  for (const test of tests) {
    const completedAt = test.completedAt ?? now;
    const isCurrentTest = completedAt >= currentStart;
    const isPreviousTest = completedAt >= previousStart && completedAt < currentStart;
    if (isCurrentTest) {
      currentScores.push(test.scorePercent ?? 0);
      activeDays.add(completedAt.toISOString().slice(0, 10));
    } else if (isPreviousTest) {
      previousScores.push(test.scorePercent ?? 0);
    }

  }

  for (const answer of answers) {
      const lesson = answer.question.lesson;
      const section = lesson.section;
      const curriculum = section.curriculum;
      const subject = curriculum.subject as SubjectKey;
      const isCurrent = answer.answeredAt >= currentStart;
      const isPrevious = answer.answeredAt >= previousStart && answer.answeredAt < currentStart;
      if (!isCurrent && !isPrevious) continue;

      const lessonAcc = lessonMap.get(lesson.id) ?? {
        id: lesson.id,
        title: lesson.title,
        subject,
        curriculumId: curriculum.id,
        curriculumName: curriculum.name,
        sectionId: section.id,
        sectionTitle: section.title,
        attempts: 0,
        correct: 0,
        previousAttempts: 0,
        previousCorrect: 0,
      };
      const subjectAcc = subjectMap.get(subject) ?? {
        id: subject,
        title: subject,
        subject,
        curriculumId: "",
        curriculumName: "",
        sectionId: "",
        sectionTitle: "",
        attempts: 0,
        correct: 0,
        previousAttempts: 0,
        previousCorrect: 0,
      };

      if (isCurrent) {
        currentAnswered += 1;
        currentCorrect += answer.isCorrect ? 1 : 0;
        lessonAcc.attempts += 1;
        lessonAcc.correct += answer.isCorrect ? 1 : 0;
        subjectAcc.attempts += 1;
        subjectAcc.correct += answer.isCorrect ? 1 : 0;
        if (typeof answer.responseTimeMs === "number" && answer.responseTimeMs >= 0 && answer.responseTimeMs <= 30 * 60 * 1000) {
          responseTimes.push(answer.responseTimeMs);
        }
        if (!answer.isCorrect) {
          const existing = errorMap.get(answer.questionId);
          if (existing) {
            existing.wrongCount += 1;
            if (answer.answeredAt.toISOString() > existing.lastWrongAt) existing.lastWrongAt = answer.answeredAt.toISOString();
          } else {
            errorMap.set(answer.questionId, {
              questionId: answer.questionId,
              lessonId: lesson.id,
              lessonTitle: lesson.title,
              sectionTitle: section.title,
              subject,
              prompt: answer.question.prompt,
              wrongCount: 1,
              lastWrongAt: answer.answeredAt.toISOString(),
            });
          }
        }
      } else {
        lessonAcc.previousAttempts += 1;
        lessonAcc.previousCorrect += answer.isCorrect ? 1 : 0;
        subjectAcc.previousAttempts += 1;
        subjectAcc.previousCorrect += answer.isCorrect ? 1 : 0;
      }
      lessonMap.set(lesson.id, lessonAcc);
      subjectMap.set(subject, subjectAcc);
  }

  const lessons = Array.from(lessonMap.values())
    .filter((item) => item.attempts > 0)
    .map(finalize)
    .sort((a, b) => b.accuracy - a.accuracy || (b.trend ?? -999) - (a.trend ?? -999) || a.title.localeCompare(b.title, "ar"));

  const repeatedMistakeBase = Array.from(errorMap.values())
    .filter((item) => item.wrongCount >= 2)
    .sort((a, b) => b.wrongCount - a.wrongCount || b.lastWrongAt.localeCompare(a.lastWrongAt))
    .slice(0, 60);

  const repeatedQuestionRows = options.includeRepeatedQuestionDetails && repeatedMistakeBase.length
    ? await prisma.practiceQuestion.findMany({
        where: { id: { in: repeatedMistakeBase.map((item) => item.questionId) } },
        select: {
          id: true,
          optionA: true,
          optionB: true,
          optionC: true,
          optionD: true,
          correctOption: true,
          imageMimeType: true,
        },
      })
    : [];
  const repeatedQuestionMap = new Map(repeatedQuestionRows.map((question) => [question.id, question]));
  const repeatedMistakes: StudentAnalytics["repeatedMistakes"] = repeatedMistakeBase.map((item) => {
    const question = repeatedQuestionMap.get(item.questionId);
    return {
      ...item,
      options: [question?.optionA ?? "", question?.optionB ?? "", question?.optionC ?? "", question?.optionD ?? ""] as [string, string, string, string],
      correctOption: question?.correctOption ?? 0,
      hasImage: Boolean(question?.imageMimeType),
    };
  });

  const repeatedBySubject = new Map<SubjectKey, number>();
  const repeatedByLesson = new Map<string, number>();
  for (const item of repeatedMistakes) {
    repeatedBySubject.set(item.subject, (repeatedBySubject.get(item.subject) ?? 0) + item.wrongCount);
    repeatedByLesson.set(item.lessonTitle, (repeatedByLesson.get(item.lessonTitle) ?? 0) + item.wrongCount);
  }
  const topRepeatedSubject = [...repeatedBySubject.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  const topRepeatedLesson = [...repeatedByLesson.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

  const subjects = Array.from(subjectMap.values())
    .filter((item) => item.attempts > 0)
    .map((item): SubjectPerformance => {
      const accuracy = percent(item.correct, item.attempts);
      const previousAccuracy = item.previousAttempts ? percent(item.previousCorrect, item.previousAttempts) : null;
      return {
        subject: item.subject,
        attempts: item.attempts,
        correct: item.correct,
        accuracy,
        previousAccuracy,
        trend: previousAccuracy === null ? null : Math.round((accuracy - previousAccuracy) * 10) / 10,
        repeatedMistakes: repeatedMistakes.filter((mistake) => mistake.subject === item.subject).length,
      };
    })
    .sort((a, b) => b.accuracy - a.accuracy || (b.trend ?? -999) - (a.trend ?? -999));

  const curricula: CurriculumPerformance[] = curriculumStructure.map((curriculum) => {
    const sections = curriculum.sections.map((section): CurriculumSectionPerformance => {
      const sectionLessons = section.lessons.map((lesson): CurriculumLessonPerformance => {
        const acc = lessonMap.get(lesson.id);
        const attempts = acc?.attempts ?? 0;
        const correct = acc?.correct ?? 0;
        const accuracy = attempts ? percent(correct, attempts) : null;
        return {
          id: lesson.id,
          title: lesson.title,
          attempts,
          correct,
          accuracy,
          status: statusFor(accuracy ?? 0, attempts),
        };
      });
      const attempts = sectionLessons.reduce((sum, lesson) => sum + lesson.attempts, 0);
      const correct = sectionLessons.reduce((sum, lesson) => sum + lesson.correct, 0);
      const accuracy = attempts ? percent(correct, attempts) : null;
      return {
        id: section.id,
        title: section.title,
        attempts,
        correct,
        accuracy,
        status: statusFor(accuracy ?? 0, attempts),
        lessons: sectionLessons,
      };
    });
    const attempts = sections.reduce((sum, section) => sum + section.attempts, 0);
    const correct = sections.reduce((sum, section) => sum + section.correct, 0);
    const accuracy = attempts ? percent(correct, attempts) : null;
    return {
      id: curriculum.id,
      name: curriculum.name,
      subject: curriculum.subject as SubjectKey,
      attempts,
      correct,
      accuracy,
      status: statusFor(accuracy ?? 0, attempts),
      sections,
    };
  });

  const averageScore = avg(currentScores);
  const previousAverageScore = avg(previousScores);

  return {
    generatedAt: now.toISOString(),
    rangeDays,
    completedTests: currentScores.length,
    answeredQuestions: currentAnswered,
    correctAnswers: currentCorrect,
    accuracy: percent(currentCorrect, currentAnswered),
    averageScore: averageScore === null ? null : Math.round(averageScore * 10) / 10,
    previousAverageScore: previousAverageScore === null ? null : Math.round(previousAverageScore * 10) / 10,
    scoreTrend: averageScore === null || previousAverageScore === null ? null : Math.round((averageScore - previousAverageScore) * 10) / 10,
    averageResponseSeconds: responseTimes.length ? Math.round((responseTimes.reduce((sum, value) => sum + value, 0) / responseTimes.length) / 100) / 10 : null,
    activeDays: activeDays.size,
    strengths: lessons.filter((lesson) => lesson.status === "strong").sort((a, b) => b.accuracy - a.accuracy || (b.trend ?? -999) - (a.trend ?? -999)).slice(0, 8),
    focusLessons: lessons.filter((lesson) => lesson.status === "needs_work").sort((a, b) => a.accuracy - b.accuracy || (a.trend ?? 999) - (b.trend ?? 999)).slice(0, 8),
    lessons,
    subjects,
    curricula,
    repeatedMistakes,
    recentTests: tests
      .filter((test) => (test.completedAt ?? previousStart) >= currentStart)
      .slice(0, 10)
      .map((test) => ({
        id: test.id,
        title: test.title,
        scorePercent: Math.round((test.scorePercent ?? 0) * 10) / 10,
        completedAt: (test.completedAt ?? now).toISOString(),
        questionCount: test.questionCount,
      })),
    topRepeatedSubject,
    topRepeatedLesson,
  };
}


function boundedPercent(value: number) {
  return Math.max(0, Math.min(100, Math.round(value * 10) / 10));
}

export async function getTrainingTestDetailedResult(userId: string, testId: string) {
  const test = await prisma.trainingTest.findFirst({
    where: { id: testId, userId, status: "completed" },
    select: {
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
      items: {
        orderBy: { position: "asc" },
        select: {
          position: true,
          questionId: true,
          choiceOrder: true,
          isFlagged: true,
          question: {
            select: {
              prompt: true,
              optionA: true,
              optionB: true,
              optionC: true,
              optionD: true,
              correctOption: true,
              lesson: {
                select: {
                  id: true,
                  title: true,
                  section: { select: { curriculum: { select: { subject: true } } } },
                },
              },
            },
          },
        },
      },
      answers: {
        select: {
          questionId: true,
          selectedOption: true,
          isCorrect: true,
          responseTimeMs: true,
        },
      },
    },
  });
  if (!test) return null;

  const answers = new Map(test.answers.map((answer) => [answer.questionId, answer] as const));
  const lessonStats = new Map<string, { id: string; title: string; subject: SubjectKey; correct: number; total: number }>();

  const questions = test.items.map((item) => {
    const answer = answers.get(item.questionId);
    const canonical = [item.question.optionA, item.question.optionB, item.question.optionC, item.question.optionD];
    const order = Array.isArray(item.choiceOrder) ? item.choiceOrder.map(Number) : [0, 1, 2, 3];
    const safeOrder = order.length === 4
      && new Set(order).size === 4
      && order.every((value) => value >= 0 && value <= 3)
      ? order
      : [0, 1, 2, 3];
    const selectedDisplayIndex = answer ? safeOrder.indexOf(answer.selectedOption) : -1;
    const correctDisplayIndex = safeOrder.indexOf(item.question.correctOption);
    const lesson = item.question.lesson;
    const subject = lesson.section.curriculum.subject as SubjectKey;
    const stat = lessonStats.get(lesson.id) ?? { id: lesson.id, title: lesson.title, subject, correct: 0, total: 0 };
    stat.total += 1;
    if (answer?.isCorrect) stat.correct += 1;
    lessonStats.set(lesson.id, stat);

    return {
      id: item.questionId,
      position: item.position,
      prompt: item.question.prompt,
      options: safeOrder.map((index) => canonical[index] ?? ""),
      selectedDisplayIndex: selectedDisplayIndex >= 0 ? selectedDisplayIndex : null,
      correctDisplayIndex: correctDisplayIndex >= 0 ? correctDisplayIndex : 0,
      status: !answer ? "unanswered" as const : answer.isCorrect ? "correct" as const : "wrong" as const,
      responseTimeMs: answer?.responseTimeMs ?? null,
      isFlagged: item.isFlagged,
      lesson: { id: lesson.id, title: lesson.title, subject },
    };
  });

  const lessons = Array.from(lessonStats.values())
    .map((lesson) => ({
      ...lesson,
      accuracy: lesson.total ? boundedPercent((lesson.correct / lesson.total) * 100) : 0,
    }))
    .sort((a, b) => b.total - a.total || b.accuracy - a.accuracy);

  return {
    test: {
      id: test.id,
      title: test.title,
      questionCount: test.questionCount,
      correctCount: test.correctCount,
      wrongCount: test.wrongCount,
      unansweredCount: test.unansweredCount,
      flaggedCount: test.flaggedCount,
      scorePercent: boundedPercent(Number(test.scorePercent ?? 0)),
      elapsedSeconds: test.elapsedSeconds,
      completedAt: test.completedAt?.toISOString() ?? null,
    },
    questions,
    lessons,
  };
}
