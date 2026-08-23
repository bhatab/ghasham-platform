import { cache } from "react";

import prisma from "@/lib/prisma";

export type TestPrepSubjectKey = "math" | "physics" | "chemistry" | "biology";

export interface TestPrepLessonItem {
  id: string;
  title: string;
  sectionTitle: string;
}

export interface TestPrepCurriculumGroup {
  id: string;
  name: string;
  subject: TestPrepSubjectKey;
  lessons: TestPrepLessonItem[];
}

export interface TestPrepSubjectGroup {
  key: TestPrepSubjectKey;
  curricula: TestPrepCurriculumGroup[];
  lessonCount: number;
}

export const getTestPrepSubjectGroups = cache(async (courseId: string | null): Promise<TestPrepSubjectGroup[]> => {
  if (!courseId) return [];

  const curricula = await prisma.curriculum.findMany({
    where: {
      courseId,
      isVisible: true,
      hasLessons: true,
    },
    orderBy: [
      { subject: "asc" },
      { sortOrder: "asc" },
      { name: "asc" },
    ],
    select: {
      id: true,
      name: true,
      subject: true,
      sections: {
        orderBy: { sortOrder: "asc" },
        select: {
          id: true,
          title: true,
          lessons: {
            orderBy: { sortOrder: "asc" },
            select: {
              id: true,
              title: true,
            },
          },
        },
      },
    },
  });

  const map = new Map<TestPrepSubjectKey, TestPrepSubjectGroup>();

  for (const curriculum of curricula) {
    const subjectKey = curriculum.subject as TestPrepSubjectKey;
    const lessons = curriculum.sections.flatMap((section) =>
      section.lessons.map((lesson) => ({
        id: lesson.id,
        title: lesson.title,
        sectionTitle: section.title,
      })),
    );

    if (!lessons.length) continue;

    const existing = map.get(subjectKey) ?? {
      key: subjectKey,
      curricula: [],
      lessonCount: 0,
    };

    existing.curricula.push({
      id: curriculum.id,
      name: curriculum.name,
      subject: subjectKey,
      lessons,
    });
    existing.lessonCount += lessons.length;
    map.set(subjectKey, existing);
  }

  const sortOrder: TestPrepSubjectKey[] = ["math", "physics", "chemistry", "biology"];
  return sortOrder
    .map((key) => map.get(key))
    .filter((value): value is TestPrepSubjectGroup => Boolean(value));
});
