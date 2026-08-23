"use server";

import { getAdminCourseActor } from "@/lib/admin";
import prisma from "@/lib/prisma";

export async function getCourseEnrollments(courseId: string, page = 1, pageSize = 50) {
  const guard = await getAdminCourseActor(courseId, { permission: "ENROLLMENTS_VIEW" });
  if (!guard || !courseId) return [];

  return prisma.activatedCourses.findMany({
    where: { courseId, user: { isAdmin: false, permissions: "0" } },
    orderBy: { activatedAt: "desc" },
    select: {
      id: true,
      isActive: true,
      activatedAt: true,
      user: { select: { id: true, firstName: true, lastName: true, phone: true } },
    },
    skip: (Math.max(1, page) - 1) * Math.min(Math.max(pageSize, 1), 50),
    take: Math.min(Math.max(pageSize, 1), 50),
  });
}
