"use server";

import bcrypt from "bcrypt";
import { revalidatePath } from "next/cache";

import { getAdminActor } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { logEvent, maskPhoneForLog } from "@/lib/logger";
import { normalizePhoneFromFormData } from "@/lib/phone";
import { permanentlyDeleteUser } from "@/lib/account-deletion";

/** Creates a student account. Requires USERS_CREATE. */
export async function createStudent(formData: FormData): Promise<void> {
  const guard = await getAdminActor({ permission: "USERS_CREATE" });
  if (!guard) return;

  const phone = normalizePhoneFromFormData(formData);
  const firstName = String(formData.get("firstName") ?? "").trim();
  const lastName = String(formData.get("lastName") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!phone || !firstName || !lastName || password.length < 10) return;

  const existing = await prisma.user.findUnique({
    where: { phone },
    select: { id: true },
  });
  if (existing) return;

  const student = await prisma.user.create({
    data: {
      phone,
      firstName: firstName.slice(0, 80),
      lastName: lastName.slice(0, 80),
      password: await bcrypt.hash(password, 12),
      isActive: true,
      isAdmin: false,
      permissions: "0",
    },
    select: { id: true },
  });

  await logEvent("ADMIN_CREATE_STUDENT", {
    actorId: guard.user.id,
    targetId: student.id,
  });
  revalidatePath("/admin/students");
  revalidatePath("/admin");
}

/**
 * Toggles a student account's active state.
 * Requires USERS_EDIT. Regular users (including other admins) are never
 * toggled by this action — admins are managed in actions/admin/admins.
 */
export async function toggleStudentActive(formData: FormData): Promise<void> {
  const guard = await getAdminActor({ permission: "USERS_EDIT" });
  if (!guard) return;

  const userId = formData.get("userId")?.toString();
  const isActive = formData.get("isActive")?.toString() === "true";

  if (!userId) return;

  const target = await prisma.user.findFirst({
    where: { id: userId, isAdmin: false, permissions: "0" },
    select: { id: true },
  });
  if (!target) return;

  await prisma.user.update({
    where: { id: userId },
    data: { isActive },
  });

  await logEvent("ADMIN_TOGGLE_STUDENT", {
    actorId: guard.user.id,
    targetId: userId,
    isActive,
  });

  revalidatePath("/admin/students");
  revalidatePath(`/admin/students/${userId}`);
  revalidatePath("/admin");
}

/**
 * Updates editable student profile fields, including the phone number.
 * Phone changes are rejected when the destination number is already owned,
 * pending activation, allow-listed for another record, or banned.
 * Requires USERS_EDIT.
 */
export async function updateStudentDetails(formData: FormData): Promise<{ success: boolean; error?: "PHONE_CONFLICT" | "INVALID" | "FAILED" }> {
  const guard = await getAdminActor({ permission: "USERS_EDIT" });
  if (!guard) return { success: false, error: "FAILED" };

  const userId = String(formData.get("userId") ?? "");
  const phone = normalizePhoneFromFormData(formData);
  const firstName = String(formData.get("firstName") ?? "").trim().slice(0, 80);
  const lastName = String(formData.get("lastName") ?? "").trim().slice(0, 80);
  const genderRaw = String(formData.get("gender") ?? "");
  const gender = genderRaw === "male" || genderRaw === "female" ? genderRaw : null;
  const localeRaw = String(formData.get("preferredLocale") ?? "ar");
  const preferredLocale = localeRaw === "en" ? "en" : "ar";

  if (!userId || !phone) return { success: false, error: "INVALID" };

  const target = await prisma.user.findFirst({
    where: { id: userId, isAdmin: false, permissions: "0" },
    select: { id: true, phone: true },
  });
  if (!target) return { success: false, error: "INVALID" };

  const phoneChanged = phone !== target.phone;
  if (phoneChanged) {
    const [userConflict, allowedConflict, pendingConflict, banConflict] = await Promise.all([
      prisma.user.findUnique({ where: { phone }, select: { id: true } }),
      prisma.knownAllowed.findUnique({ where: { phone }, select: { id: true } }),
      prisma.pendingRegistration.findUnique({ where: { phone }, select: { phone: true } }),
      prisma.bannedUsers.findUnique({ where: { phone }, select: { id: true } }),
    ]);
    if (userConflict || allowedConflict || pendingConflict || banConflict) return { success: false, error: "PHONE_CONFLICT" };
  }

  try {
    await prisma.$transaction(async (tx) => {
      const [oldAllowed, oldPending, oldBan] = phoneChanged
        ? await Promise.all([
            tx.knownAllowed.findUnique({ where: { phone: target.phone }, select: { id: true } }),
            tx.pendingRegistration.findUnique({ where: { phone: target.phone }, select: { phone: true } }),
            tx.bannedUsers.findUnique({ where: { phone: target.phone }, select: { id: true } }),
          ])
        : [null, null, null];

      await tx.user.update({
        where: { id: userId },
        data: {
          phone,
          firstName: firstName || null,
          lastName: lastName || null,
          gender,
          preferredLocale,
        },
      });

      if (oldAllowed) {
        await tx.knownAllowed.update({
          where: { phone: target.phone },
          data: { phone, firstName: firstName || null, lastName: lastName || null },
        });
      }
      if (oldPending) {
        await tx.pendingRegistration.update({
          where: { phone: target.phone },
          data: { phone, firstName: firstName || null, lastName: lastName || null },
        });
      }
      if (oldBan) {
        await tx.bannedUsers.update({ where: { phone: target.phone }, data: { phone } });
      }
    });
  } catch (error) {
    console.error("[ADMIN_UPDATE_STUDENT]: unable to update student", error);
    return { success: false, error: "FAILED" };
  }

  await logEvent("ADMIN_UPDATE_STUDENT", {
    actorId: guard.user.id,
    targetId: userId,
    phoneChanged,
    oldPhone: phoneChanged ? maskPhoneForLog(target.phone) : null,
    newPhone: phoneChanged ? maskPhoneForLog(phone) : null,
    gender,
    preferredLocale,
  });

  revalidatePath("/admin/students");
  revalidatePath(`/admin/students/${userId}`);
  return { success: true };
}

/** Updates or removes a student's avatar. Requires USERS_EDIT. */
export async function updateStudentAvatar(userId: string, avatar: string | null): Promise<{ success: boolean; error?: string }> {
  const guard = await getAdminActor({ permission: "USERS_EDIT" });
  if (!guard) return { success: false, error: "NO_PERMISSION" };
  const normalized = avatar?.trim() || null;
  if (!userId || (normalized && normalized.length > 4_000)) return { success: false, error: "INVALID" };
  const target = await prisma.user.findFirst({ where: { id: userId, isAdmin: false, permissions: "0" }, select: { id: true } });
  if (!target) return { success: false, error: "NOT_FOUND" };
  await prisma.user.update({ where: { id: userId }, data: { avatar: normalized } });
  await logEvent("ADMIN_UPDATE_STUDENT_AVATAR", { actorId: guard.user.id, targetId: userId, removed: !normalized });
  revalidatePath(`/admin/students/${userId}`);
  revalidatePath("/admin/students");
  return { success: true };
}

/** Permanently deletes a student and every user-owned record. Requires USERS_DELETE. */
export async function deleteStudent(formData: FormData): Promise<void> {
  const guard = await getAdminActor({ permission: "USERS_DELETE" });
  if (!guard) return;

  const userId = String(formData.get("userId") ?? "");
  const confirmation = String(formData.get("confirmation") ?? "");
  if (!userId || confirmation !== "DELETE") return;

  const target = await prisma.user.findFirst({
    where: { id: userId, isAdmin: false, permissions: "0" },
    select: { id: true },
  });
  if (!target) return;

  // Log before deletion; permanentlyDeleteUser also removes audit rows that
  // contain the target identifier so the student's personal footprint is gone.
  await logEvent("ADMIN_DELETE_STUDENT", { actorId: guard.user.id, targetId: target.id });
  await permanentlyDeleteUser(target.id);

  revalidatePath("/admin/students");
  revalidatePath("/admin");
}

/** Permanently bans a registered student, disables the account, and revokes all sessions. */
export async function banRegisteredStudent(formData: FormData): Promise<void> {
  const guard = await getAdminActor({ permission: "BANS_EDIT" });
  if (!guard) return;

  const userId = String(formData.get("userId") ?? "");
  const reason = String(formData.get("reason") ?? "").trim().slice(0, 300);
  if (!userId) return;

  const target = await prisma.user.findFirst({
    where: { id: userId, isAdmin: false, permissions: "0" },
    select: { id: true, phone: true },
  });
  if (!target) return;

  await prisma.$transaction([
    prisma.bannedUsers.upsert({
      where: { phone: target.phone },
      create: { phone: target.phone, type: "P", reason: reason || null },
      update: { type: "P", reason: reason || null },
    }),
    prisma.user.update({ where: { id: target.id }, data: { isActive: false } }),
    prisma.refreshToken.updateMany({
      where: { userId: target.id, isRevoked: false },
      data: { isRevoked: true, revokedBy: "AdminBan" },
    }),
  ]);

  await logEvent("ADMIN_BAN_REGISTERED_STUDENT", {
    actorId: guard.user.id,
    targetId: target.id,
    reason: reason || null,
  });

  revalidatePath("/admin/students");
  revalidatePath(`/admin/students/${userId}`);
  revalidatePath("/admin/bans");
}

/** Removes a registered student's ban and reactivates the account. */
export async function unbanRegisteredStudent(formData: FormData): Promise<void> {
  const guard = await getAdminActor({ permission: "BANS_EDIT" });
  if (!guard) return;

  const userId = String(formData.get("userId") ?? "");
  if (!userId) return;

  const target = await prisma.user.findFirst({
    where: { id: userId, isAdmin: false, permissions: "0" },
    select: { id: true, phone: true },
  });
  if (!target) return;

  await prisma.$transaction([
    prisma.bannedUsers.deleteMany({ where: { phone: target.phone } }),
    prisma.user.update({ where: { id: target.id }, data: { isActive: true } }),
  ]);

  await logEvent("ADMIN_UNBAN_REGISTERED_STUDENT", {
    actorId: guard.user.id,
    targetId: target.id,
  });

  revalidatePath("/admin/students");
  revalidatePath(`/admin/students/${userId}`);
  revalidatePath("/admin/bans");
}
