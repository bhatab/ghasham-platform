"use server";

import { revalidatePath } from "next/cache";

import { getAdminActor } from "@/lib/admin";
import { logEvent } from "@/lib/logger";
import prisma from "@/lib/prisma";
import { isPermissionKey, PermissionSet, Permissions } from "@/lib/permissions";
import { normalizePhoneFromFormData } from "@/lib/phone";

function getPermissionKeys(formData: FormData) {
  return formData
    .getAll("permissions")
    .map(String)
    .filter(isPermissionKey);
}

function permissionMaskFromForm(formData: FormData) {
  const keys = getPermissionKeys(formData);
  return {
    keys,
    hex: PermissionSet.fromPermissions(keys.map((key) => Permissions[key])).toHex(),
  };
}

async function getValidCourseIds(
  formData: FormData,
  actor: { id: string; isAdmin: boolean },
): Promise<string[] | null> {
  const requested = [...new Set(formData.getAll("courseIds").map(String).filter(Boolean))].slice(0, 100);
  if (requested.length === 0) return [];
  const courses = await prisma.availableCourses.findMany({
    where: {
      id: { in: requested },
      ...(actor.isAdmin
        ? {}
        : { activatedCourses: { some: { userId: actor.id, isActive: true } } }),
    },
    select: { id: true },
  });
  return courses.length === requested.length ? courses.map((course) => course.id) : null;
}

async function syncLimitedAdminCourses(userId: string, courseIds: string[]) {
  await prisma.activatedCourses.updateMany({ where: { userId }, data: { isActive: false } });
  if (courseIds.length === 0) return;
  await prisma.activatedCourses.createMany({
    data: courseIds.map((courseId) => ({ userId, courseId, isActive: true })),
    skipDuplicates: true,
  });
  await prisma.activatedCourses.updateMany({
    where: { userId, courseId: { in: courseIds } },
    data: { isActive: true, activatedAt: new Date() },
  });
}

function revalidateAdminAccess() {
  revalidatePath("/admin/admins");
  revalidatePath("/admin/students");
  revalidatePath("/admin/content");
  revalidatePath("/my-content");
  revalidatePath("/books");
}

/** Creates either a full administrator or a course-scoped administrator. */
export async function createLimitedAdmin(formData: FormData): Promise<void> {
  const guard = await getAdminActor({ permission: "ADMINS_CREATE" });
  if (!guard) return;

  const phone = normalizePhoneFromFormData(formData);
  const accessMode = String(formData.get("accessMode") ?? "limited");
  if (!phone) return;

  const target = await prisma.user.findUnique({
    where: { phone },
    select: { id: true, isAdmin: true, permissions: true },
  });
  if (!target || target.isAdmin || target.permissions !== "0" || target.id === guard.user.id) return;

  if (accessMode === "full") {
    if (!guard.user.isAdmin) return;
    await prisma.user.update({
      where: { id: target.id },
      data: { isAdmin: true, permissions: "0", isActive: true },
    });
    await logEvent("ADMIN_GRANT_ROLE", { actorId: guard.user.id, targetId: target.id });
    revalidateAdminAccess();
    return;
  }

  const { keys, hex } = permissionMaskFromForm(formData);
  const courseIds = await getValidCourseIds(formData, { id: guard.user.id, isAdmin: guard.user.isAdmin });
  if (keys.length === 0 || hex === "0" || !courseIds?.length) return;
  if (!guard.user.isAdmin && keys.some((key) => !guard.permissions.can(key))) return;

  await prisma.user.update({
    where: { id: target.id },
    data: { isAdmin: false, permissions: hex, isActive: true },
  });
  await syncLimitedAdminCourses(target.id, courseIds);
  await logEvent("ADMIN_CREATE_LIMITED_ADMIN", {
    actorId: guard.user.id,
    targetId: target.id,
    permissionKeys: keys,
    courseIds,
  });
  revalidateAdminAccess();
}

/** Backwards-compatible full-admin action. */
export async function grantAdminRole(formData: FormData): Promise<void> {
  formData.set("accessMode", "full");
  await createLimitedAdmin(formData);
}

export async function revokeAdminRole(formData: FormData): Promise<void> {
  const guard = await getAdminActor({ allOf: ["ADMINS_DELETE"] });
  if (!guard?.user.isAdmin) return;

  const targetId = String(formData.get("userId") ?? "");
  if (!targetId || targetId === guard.user.id) return;

  const target = await prisma.user.findUnique({ where: { id: targetId }, select: { isAdmin: true } });
  if (!target?.isAdmin) return;

  await prisma.user.update({ where: { id: targetId }, data: { isAdmin: false, permissions: "0" } });
  await logEvent("ADMIN_REVOKE_ROLE", { actorId: guard.user.id, targetId });
  revalidateAdminAccess();
}

export async function updateAdminPermissions(formData: FormData): Promise<void> {
  const guard = await getAdminActor({ permission: "ADMINS_EDIT" });
  if (!guard) return;

  const targetId = String(formData.get("userId") ?? "");
  if (!targetId || targetId === guard.user.id) return;

  const target = await prisma.user.findUnique({
    where: { id: targetId },
    select: { id: true, isAdmin: true },
  });
  if (!target || target.isAdmin) return;

  const { keys, hex } = permissionMaskFromForm(formData);
  const courseIds = await getValidCourseIds(formData, { id: guard.user.id, isAdmin: guard.user.isAdmin });
  if (keys.length === 0 || hex === "0" || !courseIds?.length) return;
  if (!guard.user.isAdmin && keys.some((key) => !guard.permissions.can(key))) return;

  await prisma.user.update({
    where: { id: targetId },
    data: { permissions: hex, isAdmin: false },
  });
  await syncLimitedAdminCourses(targetId, courseIds);
  await logEvent("ADMIN_UPDATE_PERMISSIONS", {
    actorId: guard.user.id,
    targetId,
    permissionKeys: keys,
    courseIds,
  });
  revalidateAdminAccess();
}

export async function removeLimitedAdmin(formData: FormData): Promise<void> {
  const guard = await getAdminActor({ permission: "ADMINS_DELETE" });
  if (!guard) return;

  const targetId = String(formData.get("userId") ?? "");
  if (!targetId || targetId === guard.user.id) return;

  const result = await prisma.user.updateMany({
    where: { id: targetId, isAdmin: false, permissions: { not: "0" } },
    data: { permissions: "0" },
  });
  if (result.count === 0) return;

  await prisma.activatedCourses.updateMany({ where: { userId: targetId }, data: { isActive: false } });
  await logEvent("ADMIN_REMOVE_LIMITED_ADMIN", { actorId: guard.user.id, targetId });
  revalidateAdminAccess();
}
