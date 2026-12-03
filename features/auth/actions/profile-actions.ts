"use server";

import bcrypt from "bcrypt";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";

import prisma from "@/lib/prisma";
import { logEvent } from "@/lib/logger";
import { isPasswordStrong } from "@/lib/password";
import { isAvataaarsAvatar } from "@/lib/avataaars";
import { ACCOUNT_DELETION_GRACE_DAYS } from "@/lib/account-deletion";
import { profileInputSchema } from "@/features/auth/schemas/actions";
import { getAuthenticatedUserId } from "@/features/auth/server/current-user";
import { normalizePhoneE164, sendOtpToPhone, verifyOtp } from "@/lib/utils";
import { phoneInputSchema, otpInputSchema } from "@/features/auth/schemas/actions";
import { authRateLimit, otpRateLimit } from "@/lib/ratelimit";
import { getClientIp } from "@/lib/security/client-ip";


export type RequiredPasswordChangeResult = {
  ok: boolean;
  error?: "REQUIRED" | "MISMATCH" | "WEAK" | "CURRENT_INCORRECT" | "NOT_REQUIRED" | "FAILED";
  nextPath?: string;
};

export async function changeRequiredPassword(formData: FormData): Promise<RequiredPasswordChangeResult> {
  const userId = await getAuthenticatedUserId();
  if (!userId) return { ok: false, error: "FAILED" };

  const currentPassword = String(formData.get("currentPassword") ?? "");
  const newPassword = String(formData.get("newPassword") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");
  if (!currentPassword || !newPassword || !confirmPassword) return { ok: false, error: "REQUIRED" };
  if (newPassword !== confirmPassword) return { ok: false, error: "MISMATCH" };
  if (!isPasswordStrong(newPassword)) return { ok: false, error: "WEAK" };

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, password: true, isActive: true, mustChangePassword: true, isAdmin: true, permissions: true, onboardingCompletedAt: true },
  });
  if (!user?.isActive) return { ok: false, error: "FAILED" };
  if (!user.mustChangePassword) return { ok: false, error: "NOT_REQUIRED" };
  if (!(await bcrypt.compare(currentPassword, user.password))) return { ok: false, error: "CURRENT_INCORRECT" };

  try {
    await prisma.user.update({
      where: { id: user.id },
      data: { password: await bcrypt.hash(newPassword, 12), mustChangePassword: false },
    });
    await logEvent("REQUIRED_PASSWORD_CHANGED", { userId: user.id });
    revalidatePath("/");
    revalidatePath("/admin");
    const hasActiveCourse = !user.isAdmin && user.permissions === "0" && await prisma.activatedCourses.count({ where: { userId: user.id, isActive: true, course: { isActive: true } } }) > 0;
    const nextPath = user.isAdmin || user.permissions !== "0" ? "/admin" : hasActiveCourse && !user.onboardingCompletedAt ? "/onboarding" : "/";
    return { ok: true, nextPath };
  } catch {
    return { ok: false, error: "FAILED" };
  }
}

export async function updateProfile(formData: FormData) {
  const t = await getTranslations("Auth");
  const userId = await getAuthenticatedUserId();
  if (!userId) return { error: t("sessionExpired"), status: 401 };

  const parsed = profileInputSchema.safeParse({
    hasNameFields: formData.has("firstName") || formData.has("lastName"),
    firstName: String(formData.get("firstName") || ""),
    lastName: String(formData.get("lastName") || ""),
    currentPassword: String(formData.get("currentPassword") || ""),
    newPassword: String(formData.get("newPassword") || ""),
    confirmPassword: String(formData.get("confirmPassword") || ""),
  });
  if (!parsed.success) return { error: t("fieldsRequired"), status: 400 };

  const { hasNameFields, firstName, lastName, currentPassword, newPassword, confirmPassword } = parsed.data;

  if (!hasNameFields && !newPassword) {
    return { error: t("noProfileChanges"), status: 400 };
  }

  if (newPassword) {
    if (!currentPassword || newPassword !== confirmPassword) {
      return { error: t("passwordsDoNotMatch"), status: 400 };
    }
    if (!isPasswordStrong(newPassword)) {
      return { error: t("weakPassword"), status: 400 };
    }
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, password: true, isActive: true },
  });
  if (!user || !user.isActive) {
    return { error: t("sessionExpired"), status: 401 };
  }

  if (newPassword && !(await bcrypt.compare(currentPassword, user.password))) {
    return { error: t("currentPasswordIncorrect"), status: 400 };
  }

  await prisma.user.update({
    where: { id: user.id },
    data: {
      ...(hasNameFields ? { firstName: firstName || null, lastName: lastName || null } : {}),
      ...(newPassword ? { password: await bcrypt.hash(newPassword, 10), mustChangePassword: false } : {}),
    },
  });

  revalidatePath("/");
  revalidatePath("/profile");
  return { success: true };
}

export async function sendPhoneUpdateOtp(phoneRaw: string) {
  const t = await getTranslations("Auth");
  const userId = await getAuthenticatedUserId();
  if (!userId) return { success: false, error: t("sessionExpired") };
  const parsed = phoneInputSchema.safeParse(phoneRaw);
  const phone = parsed.success ? normalizePhoneE164(parsed.data) : null;
  if (!phone) return { success: false, error: t("invalidPhoneNumberOrUnSupportedCountry") };
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { phone: true, isActive: true } });
  if (!user?.isActive) return { success: false, error: t("sessionExpired") };
  if (user.phone === phone) return { success: false, error: t("phoneAlreadyRegistered") };
  if (await prisma.user.findUnique({ where: { phone }, select: { id: true } })) return { success: false, error: t("phoneAlreadyRegistered") };
  const ip = await getClientIp();
  if (!(await authRateLimit.limit(`phone_update_send_${userId}_${ip}`)).success) return { success: false, error: t("tooManyRequests") };
  if (!(await otpRateLimit.limit(`phone_update_${phone}`)).success) return { success: false, error: t("waitBeforeResend") };
  const method = phone.startsWith("+966") ? "sms" : "whatsapp";
  if (!(await sendOtpToPhone(phone, "update-phone", method))) return { success: false, error: t("otpSendFailed") };
  return { success: true, phone, deliveryMethod: method };
}

export async function confirmPhoneUpdateOtp(phoneRaw: string, otpRaw: string) {
  const t = await getTranslations("Auth");
  const userId = await getAuthenticatedUserId();
  if (!userId) return { success: false, error: t("sessionExpired") };
  const parsedPhone = phoneInputSchema.safeParse(phoneRaw);
  const parsedOtp = otpInputSchema.safeParse(otpRaw);
  const phone = parsedPhone.success ? normalizePhoneE164(parsedPhone.data) : null;
  if (!phone || !parsedOtp.success) return { success: false, error: t("invalidOtp") };
  const ip = await getClientIp();
  if (!(await authRateLimit.limit(`phone_update_verify_${userId}_${ip}`)).success) return { success: false, error: t("tooManyRequests") };
  if (await prisma.user.findUnique({ where: { phone }, select: { id: true } })) return { success: false, error: t("phoneAlreadyRegistered") };
  if (!(await verifyOtp(phone, parsedOtp.data))) return { success: false, error: t("invalidOtp") };
  try {
    await prisma.user.update({ where: { id: userId }, data: { phone } });
    await logEvent("ACCOUNT_PHONE_UPDATED", { userId });
    revalidatePath("/profile");
    return { success: true };
  } catch {
    return { success: false, error: t("phoneAlreadyRegistered") };
  }
}

export async function updateAvatar(avatar: string | null) {
  const t = await getTranslations("Profile");
  const userId = await getAuthenticatedUserId();
  if (!userId) return { error: t("sessionExpired"), status: 401 };

  if (avatar !== null && !isAvataaarsAvatar(avatar)) {
    return { error: t("invalidAvatar"), status: 400 };
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      phone: true,
      isActive: true,
      avatar: true,
      deletionScheduledFor: true,
    },
  });

  if (!user?.isActive || user.deletionScheduledFor) {
    return { error: t("sessionExpired"), status: 401 };
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { avatar },
  });

  revalidatePath("/");
  revalidatePath("/profile");
  return { success: true };
}

export async function requestAccountDeletion(currentPassword: string) {
  const t = await getTranslations("Profile");
  const userId = await getAuthenticatedUserId();
  if (!userId) return { error: t("sessionExpired"), status: 401 };

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      phone: true,
      password: true,
      isActive: true,
      deletionScheduledFor: true,
    },
  });

  if (!user || user.deletionScheduledFor) {
    return { error: t("sessionExpired"), status: 401 };
  }
  if (!currentPassword || !(await bcrypt.compare(currentPassword, user.password))) {
    return { error: t("currentPasswordIncorrect"), status: 400 };
  }

  const now = new Date();
  const scheduledFor = new Date(now.getTime() + ACCOUNT_DELETION_GRACE_DAYS * 24 * 60 * 60 * 1000);

  await prisma.$transaction([
    prisma.refreshToken.updateMany({
      where: { userId: user.id, isRevoked: false },
      data: { isRevoked: true, revokedBy: "AccountDeletion" },
    }),
    prisma.user.update({
      where: { id: user.id },
      data: {
        isActive: false,
        deletionRequestedAt: now,
        deletionScheduledFor: scheduledFor,
      },
    }),
  ]);

  await logEvent("ACCOUNT_DELETION_REQUESTED", {
    userId: user.id,
    scheduledFor: scheduledFor.toISOString(),
  });

  const cookieStore = await cookies();
  cookieStore.delete("access_token");
  cookieStore.delete("refresh_token");

  revalidatePath("/");
  revalidatePath("/profile");
  return { success: true, scheduledFor: scheduledFor.toISOString() };
}

/**
 * Initiates the registration process for a user.
 *
 * @param {string} phoneRaw - The phone number of the user.
 * @returns {Promise<{ success?: boolean; error?: string; status?: number }>} An object containing the registration result.
 */
