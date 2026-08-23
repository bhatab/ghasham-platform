"use server";

import { getAdminActor, getAdminCourseActor } from "@/lib/admin";
import prisma from "@/lib/prisma";

/** Lists all courses with subscription counts. Requires COURSES_VIEW. */
export async function getCourses(page = 1, pageSize = 50) {
  const guard = await getAdminActor({ permission: "COURSES_VIEW" });
  if (!guard) return [];

  return prisma.availableCourses.findMany({
    where: guard.user.isAdmin
      ? undefined
      : { activatedCourses: { some: { userId: guard.user.id, isActive: true } } },
    orderBy: [{ isActive: "desc" }, { shortCode: "asc" }],
    select: {
      id: true,
      shortCode: true,
      startingDate: true,
      endingDate: true,
      isActive: true,
      _count: {
        select: { activatedCourses: true, books: { where: { filePath: { not: null }, curriculumId: { not: null } } } },
      },
    },
    skip: (Math.max(1, page) - 1) * Math.min(Math.max(pageSize, 1), 50),
    take: Math.min(Math.max(pageSize, 1), 50),
  });
}

/** Full snapshot for a single course dashboard. Requires COURSES_VIEW. */
export async function getCourseDashboard(courseId: string) {
  const guard = await getAdminCourseActor(courseId, { permission: "COURSES_VIEW" });
  if (!guard) return null;

  const course = await prisma.availableCourses.findUnique({
    where: { id: courseId },
    select: {
      id: true,
      shortCode: true,
      startingDate: true,
      endingDate: true,
      isActive: true,
      _count: {
        select: { activatedCourses: true, books: { where: { filePath: { not: null }, curriculumId: { not: null } } } },
      },
    },
  });

  if (!course) return null;

  const [activeSubscriptions, totalBooks, booksBySubject] = await Promise.all([
    prisma.activatedCourses.count({
      where: { courseId, isActive: true },
    }),
    prisma.books.count({ where: { courseId, filePath: { not: null }, curriculumId: { not: null } } }),
    prisma.books.groupBy({
      by: ["subject"],
      where: { courseId, filePath: { not: null }, curriculumId: { not: null } },
      _count: { _all: true },
    }),
  ]);

  return {
    course,
    activeSubscriptions,
    totalBooks,
    booksBySubject,
  };
}
