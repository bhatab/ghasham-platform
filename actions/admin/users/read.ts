"use server";

import { getAdminActor } from "@/lib/admin";
import prisma from "@/lib/prisma";

/**
 * Lists students (non-admin users) with their latest activity.
 * Requires USERS_VIEW.
 */
export async function getStudents(limit = 50) {
  const guard = await getAdminActor({ permission: "USERS_VIEW" });
  if (!guard) return [];

  return prisma.user.findMany({
    where: { isAdmin: false, permissions: "0" },
    orderBy: [{ createdAt: "desc" }],
    select: {
      id: true,
      firstName: true,
      lastName: true,
      phone: true,
      isActive: true,
      createdAt: true,
    },
    take: Math.min(Math.max(limit, 1), 50),
  });
}

/**
 * Fetches a single student's full profile.
 * Requires USERS_VIEW.
 */
export async function getStudent(studentId: string) {
  const guard = await getAdminActor({ permission: "USERS_VIEW" });
  if (!guard) return null;

  return prisma.user.findFirst({
    where: { id: studentId, isAdmin: false, permissions: "0" },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      phone: true,
      avatar: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
      activatedCourses: {
        select: {
          id: true,
          isActive: true,
          activatedAt: true,
          course: { select: { id: true, shortCode: true } },
        },
      },
    },
  });
}

/** Student counts for dashboard cards. Requires USERS_VIEW. */
export async function getStudentStats() {
  const guard = await getAdminActor({ permission: "USERS_VIEW" });
  if (!guard) return null;

  const [total, active, admins] = await Promise.all([
    prisma.user.count({ where: { isAdmin: false, permissions: "0" } }),
    prisma.user.count({ where: { isAdmin: false, permissions: "0", isActive: true } }),
    prisma.user.count({ where: { OR: [{ isAdmin: true }, { permissions: { not: "0" } }] } }),
  ]);

  return { total, active, admins };
}
