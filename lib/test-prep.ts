import { cache } from "react";

import prisma from "@/lib/prisma";

export type TestPrepSubjectKey = "math" | "physics" | "chemistry" | "biology";

export interface TestPrepLessonItem {
  id: string;
  title: string;
  sectionTitle: string;
  questionCount: number;
}

export interface TestPrepContentSubject {
  key: TestPrepSubjectKey;
  curriculumId: string;
  lessons: TestPrepLessonItem[];
}

export interface TestPrepContentGroup {
  id: string;
  name: string;
  subjects: TestPrepContentSubject[];
  lessonCount: number;
}

/**
 * Returns the actual online-test curriculum groups configured for the active
 * course. Unified curriculum members share groupId and are exposed as one
 * selectable content item, with their subject-specific lessons nested below.
 */
export const getTestPrepContentGroups = cache(
  async (courseId: string | null): Promise<TestPrepContentGroup[]> => {
    if (!courseId) return [];

    const curricula = await prisma.curriculum.findMany({
      where: {
        courseId,
        isVisible: true,
        hasLessons: true,
        hasOnlineTests: true,
      },
      orderBy: [
        { sortOrder: "asc" },
        { name: "asc" },
        { subject: "asc" },
      ],
      select: {
        id: true,
        groupId: true,
        name: true,
        subject: true,
        isUnified: true,
        sections: {
          orderBy: { sortOrder: "asc" },
          select: {
            title: true,
            lessons: {
              orderBy: { sortOrder: "asc" },
              select: {
                id: true,
                title: true,
                _count: {
                  select: {
                    practiceQuestions: { where: { isActive: true } },
                  },
                },
              },
            },
          },
        },
      },
    });

    const groups = new Map<string, TestPrepContentGroup>();

    for (const curriculum of curricula) {
      const groupKey = curriculum.isUnified ? curriculum.groupId : curriculum.id;
      const lessons = curriculum.sections.flatMap((section) =>
        section.lessons.map((lesson) => ({
          id: lesson.id,
          title: lesson.title,
          sectionTitle: section.title,
          questionCount: lesson._count.practiceQuestions,
        })),
      );

      const current = groups.get(groupKey) ?? {
        id: groupKey,
        name: curriculum.name,
        subjects: [],
        lessonCount: 0,
      };

      current.subjects.push({
        key: curriculum.subject as TestPrepSubjectKey,
        curriculumId: curriculum.id,
        lessons,
      });
      current.lessonCount += lessons.length;
      groups.set(groupKey, current);
    }

    return Array.from(groups.values());
  },
);
