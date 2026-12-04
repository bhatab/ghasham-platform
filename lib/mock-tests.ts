import "server-only";

import type { TestPrepSubjectKey } from "@/features/test-prep/model/content-contract";
import prisma from "@/lib/prisma";
import { shuffled } from "@/lib/training-tests";

export {
  MOCK_TEST_DURATION_MINUTES,
  MOCK_TEST_DURATION_SECONDS,
  MOCK_TEST_QUESTION_COUNT,
  MOCK_TEST_SECTION_COUNT,
  MOCK_TEST_SECTION_MINUTES,
  MOCK_TEST_SECTION_QUESTIONS,
  MOCK_TEST_SUBJECT_PER_SECTION,
  MOCK_TEST_SUBJECT_TOTALS,
  MOCK_TEST_SUBJECTS,
} from "@/features/test-prep/model/mock-test-contract";

import {
  MOCK_TEST_SECTION_COUNT,
  MOCK_TEST_SUBJECT_PER_SECTION,
  MOCK_TEST_SUBJECT_TOTALS,
  MOCK_TEST_SUBJECTS,
} from "@/features/test-prep/model/mock-test-contract";

type MockQuestionCandidate = {
  id: string;
  lessonId: string;
  subject: TestPrepSubjectKey;
};

export async function getNextMockTitle(
  userId: string,
  courseId: string,
  deliveryMode: "electronic" | "paper",
  locale = "ar",
) {
  const count = await prisma.trainingTest.count({
    where: {
      userId,
      courseId,
      generationMode: "mock",
      deliveryMode,
      retryRootTestId: null,
    },
  });
  const sequence = count + 1;
  if (locale.toLowerCase().startsWith("ar")) {
    return deliveryMode === "paper"
      ? `اختبار محاكي ورقي ${sequence}`
      : `اختبار محاكي محوسب ${sequence}`;
  }
  return deliveryMode === "paper"
    ? `Paper Mock Test ${sequence}`
    : `Electronic Mock Test ${sequence}`;
}

export function getNextPaperMockTitle(userId: string, courseId: string, locale = "ar") {
  return getNextMockTitle(userId, courseId, "paper", locale);
}

export async function getMockCurriculumSource(courseId: string, groupId: string | null | undefined) {
  if (!groupId) return null;

  const curricula = await prisma.curriculum.findMany({
    where: {
      courseId,
      groupId,
      hasLessons: true,
      hasOnlineTests: true,
    },
    select: {
      id: true,
      subject: true,
      sections: {
        select: {
          lessons: { where: { isVisibleInTests: true }, select: { id: true } },
        },
      },
    },
  });

  const bySubject = new Map<TestPrepSubjectKey, string[]>();
  for (const curriculum of curricula) {
    const subject = curriculum.subject as TestPrepSubjectKey;
    if (!MOCK_TEST_SUBJECTS.includes(subject)) continue;
    const ids = curriculum.sections.flatMap((section) => section.lessons.map((lesson) => lesson.id));
    bySubject.set(subject, Array.from(new Set([...(bySubject.get(subject) ?? []), ...ids])));
  }

  if (MOCK_TEST_SUBJECTS.some((subject) => !(bySubject.get(subject)?.length))) return null;
  return {
    groupId,
    lessonIdsBySubject: bySubject,
    lessonIds: Array.from(new Set(MOCK_TEST_SUBJECTS.flatMap((subject) => bySubject.get(subject) ?? []))),
  };
}

export async function buildPaperMockQuestionSet(input: {
  courseId: string;
  groupId: string;
  excludedTestIds: string[];
}) {
  const source = await getMockCurriculumSource(input.courseId, input.groupId);
  if (!source) return { ok: false as const, error: "MOCK_SOURCE_NOT_CONFIGURED" as const };

  const excludedQuestionRows = input.excludedTestIds.length
    ? await prisma.trainingTestQuestion.findMany({
        where: { testId: { in: input.excludedTestIds } },
        select: { questionId: true },
      })
    : [];
  const excludedQuestionIds = new Set(excludedQuestionRows.map((row) => row.questionId));

  const selectedBySubject = new Map<TestPrepSubjectKey, MockQuestionCandidate[]>();
  const availableBySubject: Partial<Record<TestPrepSubjectKey, number>> = {};

  for (const subject of MOCK_TEST_SUBJECTS) {
    const lessonIds = source.lessonIdsBySubject.get(subject) ?? [];
    const rows = await prisma.practiceQuestion.findMany({
      where: {
        lessonId: { in: lessonIds },
        isActive: true,
        ...(excludedQuestionIds.size ? { id: { notIn: Array.from(excludedQuestionIds) } } : {}),
      },
      select: { id: true, lessonId: true },
    });
    availableBySubject[subject] = rows.length;
    const needed = MOCK_TEST_SUBJECT_TOTALS[subject];
    if (rows.length < needed) {
      return {
        ok: false as const,
        error: "MOCK_SOURCE_INSUFFICIENT_QUESTIONS" as const,
        availableBySubject,
      };
    }
    selectedBySubject.set(
      subject,
      shuffled(rows).slice(0, needed).map((row) => ({ ...row, subject })),
    );
  }

  const pointers = new Map<TestPrepSubjectKey, number>(MOCK_TEST_SUBJECTS.map((subject) => [subject, 0]));
  const selected: MockQuestionCandidate[] = [];

  for (let section = 0; section < MOCK_TEST_SECTION_COUNT; section += 1) {
    const sectionQuestions: MockQuestionCandidate[] = [];
    for (const subject of MOCK_TEST_SUBJECTS) {
      const count = MOCK_TEST_SUBJECT_PER_SECTION[subject];
      const start = pointers.get(subject) ?? 0;
      const rows = selectedBySubject.get(subject) ?? [];
      sectionQuestions.push(...rows.slice(start, start + count));
      pointers.set(subject, start + count);
    }
    // Question shuffle is mandatory, while the subject quota of every 22-question section stays intact.
    selected.push(...shuffled(sectionQuestions));
  }

  return {
    ok: true as const,
    source,
    questions: selected,
  };
}

