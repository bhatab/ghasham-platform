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
    select: { phone: true, courseShortCode: true },
  });
  if (!pending) return null;
  if (user.isAdmin) return pending;

  const courses = await prisma.availableCourses.findMany({
    where: { activatedCourses: { some: { userId: user.id, isActive: true } } },
    select: { shortCode: true },
  });
  const allowedCodes = new Set(courses.map((course) => course.shortCode));
  const hasScope = pending.courseShortCode
    .split(",")
    .map((code) => code.trim())
    .some((code) => allowedCodes.has(code));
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

  const [registered, banned, courses, existingPending] = await Promise.all([
    prisma.user.findUnique({ where: { phone }, select: { id: true } }),
    prisma.bannedUsers.findUnique({ where: { phone }, select: { id: true } }),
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
          select: { id: true, courseShortCode: true },
        })
      : null,
  ]);
  if (registered) return { ok: false, error: "PHONE_IN_USE" };
  if (banned) return { ok: false, error: "BANNED" };
  if (courses.length !== courseIds.length) return { ok: false, error: "OUT_OF_SCOPE" };
  if (originalPhone && !existingPending) return { ok: false, error: "NOT_FOUND" };
  if (originalPhone && originalPhone !== phone) {
    const conflict = await prisma.knownAllowed.findUnique({ where: { phone }, select: { id: true } });
    if (conflict) return { ok: false, error: "PHONE_IN_USE" };
  }

  let courseCodes = courses.map((course) => course.shortCode);
  if (!guard.user.isAdmin && existingPending) {
    const scopedCourses = await prisma.availableCourses.findMany({
      where: { activatedCourses: { some: { userId: guard.user.id, isActive: true } } },
      select: { shortCode: true },
    });
    const scopedCodes = new Set(scopedCourses.map((course) => course.shortCode));
    const preservedCodes = existingPending.courseShortCode
      .split(",")
      .map((code) => code.trim())
      .filter((code) => code && !scopedCodes.has(code));
    courseCodes = [...new Set([...preservedCodes, ...courseCodes])];
  }

  const data = {
    phone,
    firstName,
    lastName: lastName || null,
    courseShortCode: courseCodes.join(","),
    availableCoursesId: courses[0]?.id ?? null,
  };

  try {
    if (originalPhone) {
      await prisma.knownAllowed.update({ where: { phone: originalPhone }, data });
    } else {
      await prisma.knownAllowed.upsert({ where: { phone }, create: data, update: data });
    }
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
