"use server";

import { revalidatePath } from "next/cache";
import { randomBytes } from "crypto";
import bcrypt from "bcrypt";

import { getAdminActor } from "@/lib/admin";
import { permanentlyDeleteUser } from "@/lib/account-deletion";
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

export type CreateAdminAccountResult = {
  ok: boolean;
  error?: "INVALID" | "PHONE_IN_USE" | "PERMISSIONS_REQUIRED" | "COURSES_REQUIRED" | "FORBIDDEN" | "FAILED";
  credentials?: { phone: string; password: string };
};

function generateAdminPassword() {
  const lower = "abcdefghjkmnpqrstuvwxyz";
  const upper = "ABCDEFGHJKMNPQRSTUVWXYZ";
  const digits = "23456789";
  const all = `${lower}${upper}${digits}`;
  const byte = () => randomBytes(1)[0];
  const pick = (chars: string) => chars[byte() % chars.length];
  const chars = [pick(lower), pick(upper), pick(digits)];
  while (chars.length < 18) chars.push(pick(all));
  for (let index = chars.length - 1; index > 0; index -= 1) {
    const target = byte() % (index + 1);
    [chars[index], chars[target]] = [chars[target], chars[index]];
  }
  return chars.join("");
}

/** Creates a brand-new administrator account. Existing student accounts are never promoted. */
export async function createAdminAccount(formData: FormData): Promise<CreateAdminAccountResult> {
  const guard = await getAdminActor({ permission: "ADMINS_CREATE" });
  if (!guard) return { ok: false, error: "FORBIDDEN" };

  const phone = normalizePhoneFromFormData(formData);
  const firstName = String(formData.get("firstName") ?? "").trim().slice(0, 80);
  const lastName = String(formData.get("lastName") ?? "").trim().slice(0, 80) || null;
  const accessMode = String(formData.get("accessMode") ?? "limited");
  if (!phone || firstName.length < 2) return { ok: false, error: "INVALID" };

  const existing = await prisma.user.findUnique({ where: { phone }, select: { id: true } });
  if (existing) return { ok: false, error: "PHONE_IN_USE" };

  let permissionHex = "0";
  let permissionKeys: ReturnType<typeof getPermissionKeys> = [];
  let courseIds: string[] = [];
  if (accessMode === "full") {
    if (!guard.user.isAdmin) return { ok: false, error: "FORBIDDEN" };
  } else {
    const parsedPermissions = permissionMaskFromForm(formData);
    permissionKeys = parsedPermissions.keys;
    permissionHex = parsedPermissions.hex;
    const validCourseIds = await getValidCourseIds(formData, { id: guard.user.id, isAdmin: guard.user.isAdmin });
    if (permissionKeys.length === 0 || permissionHex === "0") return { ok: false, error: "PERMISSIONS_REQUIRED" };
    if (!validCourseIds?.length) return { ok: false, error: "COURSES_REQUIRED" };
    if (!guard.user.isAdmin && permissionKeys.some((key) => !guard.permissions.can(key))) return { ok: false, error: "FORBIDDEN" };
    courseIds = validCourseIds;
  }

  const password = generateAdminPassword();
  try {
    const target = await prisma.user.create({
      data: {
        phone,
        firstName,
        lastName,
        password: await bcrypt.hash(password, 12),
        isAdmin: accessMode === "full",
        permissions: accessMode === "full" ? "0" : permissionHex,
        isActive: true,
        mustChangePassword: true,
      },
      select: { id: true },
    });
    if (accessMode !== "full") await syncLimitedAdminCourses(target.id, courseIds);
    await logEvent(accessMode === "full" ? "ADMIN_CREATE_FULL_ADMIN" : "ADMIN_CREATE_LIMITED_ADMIN", {
      actorId: guard.user.id,
      targetId: target.id,
      permissionKeys,
      courseIds,
    });
    revalidateAdminAccess();
    return { ok: true, credentials: { phone, password } };
  } catch {
    return { ok: false, error: "FAILED" };
  }
}

/** Legacy alias kept for older callers. */
export async function createLimitedAdmin(formData: FormData): Promise<void> {
  await createAdminAccount(formData);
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


export async function deleteAdminAccount(formData: FormData): Promise<void> {
  const guard = await getAdminActor({ permission: "ADMINS_DELETE" });
  if (!guard) return;

  const targetId = String(formData.get("userId") ?? "");
  if (!targetId || targetId === guard.user.id) return;

  const target = await prisma.user.findUnique({
    where: { id: targetId },
    select: { id: true, isAdmin: true, permissions: true },
  });
  if (!target || (!target.isAdmin && target.permissions === "0")) return;
  if (target.isAdmin && !guard.user.isAdmin) return;

  const deleted = await permanentlyDeleteUser(target.id);
  if (!deleted) return;
  await logEvent("ADMIN_DELETE_ADMIN_ACCOUNT", { actorId: guard.user.id, targetId: target.id, wasRootAdmin: target.isAdmin });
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
