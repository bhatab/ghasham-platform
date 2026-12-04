import "server-only";

import prisma from "@/lib/prisma";

type EquivalentLessonContext = {
  lessonId: string;
  lessonTitle: string;
  sectionTitle: string;
  courseId: string;
  subject: "math" | "physics" | "chemistry" | "biology";
  curriculumId: string;
  canonicalCurriculumId: string;
};

async function getEquivalentLessonContext(lessonId: string): Promise<EquivalentLessonContext | null> {
  const lesson = await prisma.lesson.findUnique({
    where: { id: lessonId },
    select: {
      id: true,
      title: true,
      section: {
        select: {
          title: true,
          curriculum: {
            select: {
              id: true,
              courseId: true,
              subject: true,
              lessonsSourceId: true,
            },
          },
        },
      },
    },
  });
  if (!lesson) return null;
  const curriculum = lesson.section.curriculum;
  return {
    lessonId: lesson.id,
    lessonTitle: lesson.title,
    sectionTitle: lesson.section.title,
    courseId: curriculum.courseId,
    subject: curriculum.subject,
    curriculumId: curriculum.id,
    canonicalCurriculumId: curriculum.lessonsSourceId ?? curriculum.id,
  };
}

/**
 * Returns the current lesson plus lessons that are structural copies of the same
 * canonical lesson. Matching is deliberately restricted to curricula connected
 * through lessonsSourceId, the same subject, course, section title, and lesson title.
 */
export async function findEquivalentLessonIds(lessonId: string, expectedCourseId?: string) {
  const context = await getEquivalentLessonContext(lessonId);
  if (!context || (expectedCourseId && context.courseId !== expectedCourseId)) return [] as string[];

  const relatedCurricula = await prisma.curriculum.findMany({
    where: {
      courseId: context.courseId,
      subject: context.subject,
      isVisible: true,
      hasLessons: true,
      hasOnlineTests: true,
      OR: [
        { id: context.canonicalCurriculumId },
        { lessonsSourceId: context.canonicalCurriculumId },
      ],
    },
    select: { id: true },
  });
  const curriculumIds = Array.from(new Set(relatedCurricula.map((item) => item.id)));
  if (!curriculumIds.length) return [] as string[];

  const lessons = await prisma.lesson.findMany({
    where: {
      title: context.lessonTitle,
      isVisibleInTests: true,
      section: {
        title: context.sectionTitle,
        curriculumId: { in: curriculumIds },
      },
    },
    select: { id: true, section: { select: { curriculumId: true } } },
  });

  const ids = lessons.map((lesson) => lesson.id);
  return ids.includes(context.lessonId)
    ? [context.lessonId, ...ids.filter((id) => id !== context.lessonId)]
    : ids;
}

export async function countEquivalentLessonQuestions(lessonId: string, expectedCourseId?: string) {
  const lessonIds = await findEquivalentLessonIds(lessonId, expectedCourseId);
  if (!lessonIds.length) return 0;
  return prisma.practiceQuestion.count({ where: { lessonId: { in: lessonIds }, isActive: true } });
}
