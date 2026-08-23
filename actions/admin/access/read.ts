"use server";

import { getAdminActor } from "@/lib/admin";
import prisma from "@/lib/prisma";

export async function getPendingStudents(query = "", page = 1, pageSize = 50) {
  const guard = await getAdminActor({ anyOf: ["USERS_VIEW", "ALLOWLIST_VIEW", "ALLOWLIST_EDIT"] });
  if (!guard) return [];
  const q = query.trim().slice(0, 80);
  return prisma.knownAllowed.findMany({
    where: q ? { OR: [{ phone: { contains: q } }, { firstName: { contains: q } }, { lastName: { contains: q } }] } : undefined,
    orderBy: { updatedAt: "desc" },
    skip: (Math.max(1, page) - 1) * Math.min(Math.max(pageSize, 1), 50),
    take: Math.min(Math.max(pageSize, 1), 50),
  });
}

export async function getBannedUsers(page = 1, pageSize = 50) {
  const guard = await getAdminActor({ anyOf: ["BANS_VIEW", "BANS_EDIT"] });
  if (!guard) return [];
  const take = Math.min(Math.max(pageSize, 1), 50);
  return prisma.bannedUsers.findMany({ orderBy: { updatedAt: "desc" }, skip: (Math.max(1, page) - 1) * take, take });
}

export async function getAccessCourseOptions() {
  const guard = await getAdminActor({ anyOf: ["USERS_VIEW", "USERS_CREATE", "USERS_EDIT", "ALLOWLIST_VIEW", "ALLOWLIST_EDIT"] });
  if (!guard) return [];
  return prisma.availableCourses.findMany({
    where: guard.user.isAdmin
      ? undefined
      : { activatedCourses: { some: { userId: guard.user.id, isActive: true } } },
    orderBy: { shortCode: "asc" },
    select: { id: true, shortCode: true },
    take: 100,
  });
}
