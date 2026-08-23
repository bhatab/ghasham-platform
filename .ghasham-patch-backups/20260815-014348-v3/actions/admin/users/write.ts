"use server";

import bcrypt from "bcrypt";
import { revalidatePath } from "next/cache";

import { getAdminActor } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { logEvent } from "@/lib/logger";
import { normalizePhoneFromFormData } from "@/lib/phone";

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
}

/**
 * Updates a student's name.
 * Requires USERS_EDIT.
 */
export async function updateStudentDetails(formData: FormData): Promise<void> {
  const guard = await getAdminActor({ permission: "USERS_EDIT" });
  if (!guard) return;

  const userId = formData.get("userId")?.toString();
  const firstName = formData.get("firstName")?.toString().trim() ?? "";
  const lastName = formData.get("lastName")?.toString().trim() ?? "";

  if (!userId) return;

  const target = await prisma.user.findFirst({
    where: { id: userId, isAdmin: false, permissions: "0" },
    select: { id: true },
  });
  if (!target) return;

  await prisma.user.update({
    where: { id: userId },
    data: {
      firstName: firstName || null,
      lastName: lastName || null,
    },
  });

  await logEvent("ADMIN_UPDATE_STUDENT", {
    actorId: guard.user.id,
    targetId: userId,
  });

  revalidatePath("/admin/students");
}

/** Deletes a student and cascading sessions/enrolments. Requires USERS_DELETE. */
export async function deleteStudent(formData: FormData): Promise<void> {
  const guard = await getAdminActor({ permission: "USERS_DELETE" });
  if (!guard) return;

  const userId = String(formData.get("userId") ?? "");
  const confirmation = String(formData.get("confirmation") ?? "");
  if (!userId || confirmation !== "DELETE") return;

  const result = await prisma.user.deleteMany({
    where: { id: userId, isAdmin: false, permissions: "0" },
  });
  if (result.count === 0) return;

  await logEvent("ADMIN_DELETE_STUDENT", {
    actorId: guard.user.id,
    targetId: userId,
  });
  revalidatePath("/admin/students");
  revalidatePath("/admin");
}
