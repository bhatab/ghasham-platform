"use server";

import { getAdminActor, getAdminCourseActor } from "@/lib/admin";
import prisma from "@/lib/prisma";

/** Lists books optionally filtered by course. Requires BOOKS_VIEW. */
export async function getBooks(courseId?: string, page = 1, pageSize = 50) {
  const guard = courseId
    ? await getAdminCourseActor(courseId, { anyOf: ["BOOKS_VIEW", "FILES_VIEW"] })
    : await getAdminActor({ anyOf: ["BOOKS_VIEW", "FILES_VIEW"] });
  if (!guard) return [];

  return prisma.books.findMany({
    where: courseId
      ? { courseId }
      : guard.user.isAdmin
        ? undefined
        : { course: { activatedCourses: { some: { userId: guard.user.id, isActive: true } } } },
    orderBy: [{ subject: "asc" }, { createdAt: "desc" }],
    select: {
      id: true,
      title: true,
      subject: true,
      filePath: true,
      status: true,
      isVisible: true,
      isSecondary: true,
      createdAt: true,
      course: { select: { id: true, shortCode: true } },
    },
    skip: (Math.max(1, page) - 1) * Math.min(Math.max(pageSize, 1), 50),
    take: Math.min(Math.max(pageSize, 1), 50),
  });
}

/** Returns all courses as light options for book pickers. Requires BOOKS_VIEW. */
export async function getBookCourseOptions() {
  const guard = await getAdminActor({ anyOf: ["BOOKS_VIEW", "FILES_VIEW"] });
  if (!guard) return [];

  return prisma.availableCourses.findMany({
    where: guard.user.isAdmin
      ? undefined
      : { activatedCourses: { some: { userId: guard.user.id, isActive: true } } },
    orderBy: [{ isActive: "desc" }, { shortCode: "asc" }],
    select: { id: true, shortCode: true, isActive: true },
    take: 100,
  });
}
