"use server";

import { revalidatePath } from "next/cache";

import { getAdminActor } from "@/lib/admin";
import { logEvent, maskPhoneForLog } from "@/lib/logger";
import prisma from "@/lib/prisma";
import { normalizePhoneFromFormData } from "@/lib/phone";

const refreshAccessPages = () => {
  revalidatePath("/admin/students");
  revalidatePath("/admin/bans");
};

async function canManagePendingStudent(user: { id: string; isAdmin: boolean }, id: string) {
  const pending = await prisma.knownAllowed.findUnique({
    where: { id },
    select: { phone: true, courses: { select: { courseId: true } } },
  });
  if (!pending) return null;
  if (user.isAdmin) return pending;

  const courses = await prisma.availableCourses.findMany({
    where: { activatedCourses: { some: { userId: user.id, isActive: true } } },
    select: { id: true },
  });
  const allowedCourseIds = new Set(courses.map((course) => course.id));
  const hasScope = pending.courses.some((course) => course.courseId && allowedCourseIds.has(course.courseId));
  return hasScope ? pending : null;
}

export type PendingStudentActionResult = { ok: boolean; error?: "INVALID" | "PHONE_IN_USE" | "BANNED" | "OUT_OF_SCOPE" | "NOT_FOUND" | "FAILED" };

export async function upsertPendingStudent(formData: FormData): Promise<PendingStudentActionResult> {
  const guard = await getAdminActor({ anyOf: ["USERS_CREATE", "USERS_EDIT", "ALLOWLIST_EDIT"] });
  if (!guard) return { ok: false, error: "OUT_OF_SCOPE" };

  const originalPhone = String(formData.get("originalPhone") ?? "");
  const phone = normalizePhoneFromFormData(formData);
  const firstName = String(formData.get("firstName") ?? "").trim().slice(0, 80);
  const lastName = String(formData.get("lastName") ?? "").trim().slice(0, 80);
  const courseIds = [...new Set(formData.getAll("courseIds").map(String).filter(Boolean))].slice(0, 30);
  if (!phone || !firstName || courseIds.length === 0) return { ok: false, error: "INVALID" };

  const [registered, banned, pendingConflict, courses, existingPending] = await Promise.all([
    prisma.user.findUnique({ where: { phone }, select: { id: true } }),
    prisma.bannedUsers.findUnique({ where: { phone }, select: { id: true } }),
    originalPhone ? null : prisma.knownAllowed.findUnique({ where: { phone }, select: { id: true } }),
    prisma.availableCourses.findMany({
      where: {
        id: { in: courseIds },
        ...(guard.user.isAdmin
          ? {}
          : { activatedCourses: { some: { userId: guard.user.id, isActive: true } } }),
      },
      select: { id: true, shortCode: true },
    }),
    originalPhone
      ? prisma.knownAllowed.findUnique({
          where: { phone: originalPhone },
          select: { id: true, courses: { select: { courseId: true, courseShortCode: true } } },
        })
      : null,
  ]);
  if (registered) return { ok: false, error: "PHONE_IN_USE" };
  if (pendingConflict) return { ok: false, error: "PHONE_IN_USE" };
  if (banned) return { ok: false, error: "BANNED" };
  if (courses.length !== courseIds.length) return { ok: false, error: "OUT_OF_SCOPE" };
  if (originalPhone && !existingPending) return { ok: false, error: "NOT_FOUND" };
  if (originalPhone && originalPhone !== phone) {
    const conflict = await prisma.knownAllowed.findUnique({ where: { phone }, select: { id: true } });
    if (conflict) return { ok: false, error: "PHONE_IN_USE" };
  }

  const scopedCourseIds = guard.user.isAdmin || !existingPending ? [] : (await prisma.availableCourses.findMany({
    where: { activatedCourses: { some: { userId: guard.user.id, isActive: true } } },
    select: { id: true },
  })).map((course) => course.id);
  const preservedEntries = !guard.user.isAdmin && existingPending
    ? existingPending.courses.filter((entry) => !entry.courseId || !scopedCourseIds.includes(entry.courseId))
    : [];
  const courseEntries = [...new Map([
    ...preservedEntries.map((entry) => [entry.courseShortCode, { courseShortCode: entry.courseShortCode, courseId: entry.courseId }] as const),
    ...courses.map((course) => [course.shortCode, { courseShortCode: course.shortCode, courseId: course.id }] as const),
  ]).values()];

  const data = {
    phone,
    firstName,
    lastName: lastName || null,
    availableCoursesId: courses[0]?.id ?? null,
  };

  try {
    await prisma.$transaction(async (tx) => {
      const pending = originalPhone
        ? await tx.knownAllowed.update({ where: { phone: originalPhone }, data, select: { id: true } })
        : await tx.knownAllowed.create({ data, select: { id: true } });
      await tx.knownAllowedCourse.deleteMany({
        where: {
          knownAllowedId: pending.id,
          ...(guard.user.isAdmin || !originalPhone || scopedCourseIds.length === 0 ? {} : { courseId: { in: scopedCourseIds } }),
        },
      });
      if (courseEntries.length) {
        await tx.knownAllowedCourse.createMany({
          data: courseEntries.map((entry) => ({ knownAllowedId: pending.id, ...entry })),
          skipDuplicates: true,
        });
      }
    });
  } catch { return { ok: false, error: "FAILED" }; }

  await logEvent(originalPhone ? "ADMIN_UPDATE_PENDING_STUDENT" : "ADMIN_CREATE_PENDING_STUDENT", { actorId: guard.user.id, phone: maskPhoneForLog(phone), courseIds });
  refreshAccessPages();
  return { ok: true };
}

export async function removePendingStudent(formData: FormData): Promise<void> {
  const guard = await getAdminActor({ anyOf: ["USERS_DELETE", "ALLOWLIST_EDIT"] });
  if (!guard) return;
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  const pending = await canManagePendingStudent(guard.user, id);
  if (!pending) return;
  const result = await prisma.knownAllowed.deleteMany({ where: { id } });
  if (result.count) await logEvent("ADMIN_REMOVE_PENDING_STUDENT", { actorId: guard.user.id, id });
  refreshAccessPages();
}

export async function banPendingStudent(formData: FormData): Promise<void> {
  const guard = await getAdminActor({ permission: "BANS_EDIT" });
  if (!guard) return;
  const id = String(formData.get("id") ?? "");
  const reason = String(formData.get("reason") ?? "").trim().slice(0, 300);
  if (!id) return;
  const pending = await canManagePendingStudent(guard.user, id);
  if (!pending) return;
  await prisma.$transaction([
    prisma.bannedUsers.upsert({ where: { phone: pending.phone }, create: { phone: pending.phone, type: "P", reason: reason || null }, update: { type: "P", reason: reason || null } }),
    prisma.knownAllowed.delete({ where: { id } }),
  ]);
  await logEvent("ADMIN_BAN_PENDING_STUDENT", { actorId: guard.user.id, targetId: id });
  refreshAccessPages();
}

export async function upsertBan(formData: FormData): Promise<void> {
  const guard = await getAdminActor({ permission: "BANS_EDIT" });
  if (!guard) return;
  const phone = normalizePhoneFromFormData(formData);
  const type = formData.get("type") === "T" ? "T" : "P";
  const reason = String(formData.get("reason") ?? "").trim().slice(0, 300);
  if (!phone) return;
  await prisma.bannedUsers.upsert({ where: { phone }, create: { phone, type, reason: reason || null }, update: { type, reason: reason || null } });
  await prisma.knownAllowed.deleteMany({ where: { phone } });
  await logEvent("ADMIN_UPSERT_BAN", { actorId: guard.user.id, phone: maskPhoneForLog(phone), type });
  refreshAccessPages();
}

export async function removeBan(formData: FormData): Promise<void> {
  const guard = await getAdminActor({ permission: "BANS_EDIT" });
  if (!guard) return;
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  const result = await prisma.bannedUsers.deleteMany({ where: { id } });
  if (result.count) await logEvent("ADMIN_REMOVE_BAN", { actorId: guard.user.id, id });
  refreshAccessPages();
}
