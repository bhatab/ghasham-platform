"use server";

import { getAdminCourseActor } from "@/lib/admin";
import prisma from "@/lib/prisma";

/** Lists curriculum-backed book slots for one course. */
export async function getBooks(courseId: string, page = 1, pageSize = 50) {
  const guard = await getAdminCourseActor(courseId, { anyOf: ["BOOKS_VIEW", "FILES_VIEW"] });
  if (!guard) return [];

  return prisma.books.findMany({
    where: { courseId, curriculumId: { not: null } },
    orderBy: [{ subject: "asc" }, { sortOrder: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      title: true,
      subject: true,
      filePath: true,
      isVisible: true,
      createdAt: true,
      curriculum: { select: { id: true, name: true, bookVisible: true } },
    },
    skip: (Math.max(1, page) - 1) * Math.min(Math.max(pageSize, 1), 50),
    take: Math.min(Math.max(pageSize, 1), 50),
  });
}
