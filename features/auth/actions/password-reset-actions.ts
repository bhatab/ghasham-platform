"use server";

import bcrypt from "bcrypt";
import { getTranslations } from "next-intl/server";
import prisma from "@/lib/prisma";
import { normalizePhoneE164, sendOtpToPhone, verifyOtp } from "@/lib/utils";
import { authRateLimit, otpRateLimit } from "@/lib/ratelimit";
import { getClientIp } from "@/lib/security/client-ip";
import { isPasswordStrong } from "@/lib/password";
import { otpInputSchema, passwordResetCompletionSchema, phoneInputSchema } from "@/features/auth/schemas/actions";

const challengeTtlMs = 10 * 60 * 1000;

async function normalizeAndLimit(phoneRaw: string, action: string) {
  const t = await getTranslations("Auth");
  const parsed = phoneInputSchema.safeParse(phoneRaw);
  const phone = parsed.success ? normalizePhoneE164(parsed.data) : null;
  if (!phone) return { error: t("invalidPhoneNumberOrUnSupportedCountry") };
  const ip = await getClientIp();
  const limit = await authRateLimit.limit(`${action}_ip_${ip}`);
  if (!limit.success) return { error: t("tooManyRequests") };
  return { phone, ip };
}

export async function requestPasswordResetOtp(phoneRaw: string, method?: "sms" | "whatsapp") {
  const t = await getTranslations("Auth");
  const normalized = await normalizeAndLimit(phoneRaw, "password_reset_request");
  if (!normalized.phone) return { success: false, error: normalized.error };
  const phone = normalized.phone;
  const user = await prisma.user.findUnique({ where: { phone }, select: { id: true } });
  if (!user) return { success: false, error: t("invalidCredentials") };
  const decision = await otpRateLimit.limit(`activation_otp_${phone}`);
  if (!decision.success) return { success: false, error: t("waitBeforeResend"), retryAfter: Math.max(1, Math.ceil((decision.reset - Date.now()) / 1000)) };
  const delivery = method ?? (phone.startsWith("+966") ? "sms" : "whatsapp");
  if (!(await sendOtpToPhone(phone, "reset-password", delivery))) return { success: false, error: t("otpSendFailed") };
  await prisma.passwordResetChallenge.upsert({
    where: { phone },
    create: { phone, expiresAt: new Date(Date.now() + challengeTtlMs) },
    update: { expiresAt: new Date(Date.now() + challengeTtlMs), verifiedAt: null, otpVerified: false },
  });
  return { success: true, retryAfter: 120 };
}

export async function verifyPasswordResetOtp(phoneRaw: string, otp: string) {
  const t = await getTranslations("Auth");
  const normalized = await normalizeAndLimit(phoneRaw, "password_reset_verify");
  if (!normalized.phone) return { success: false, error: normalized.error };
  const parsedOtp = otpInputSchema.safeParse(otp);
  if (!parsedOtp.success) return { success: false, error: t("invalidOtp") };
  const challenge = await prisma.passwordResetChallenge.findUnique({ where: { phone: normalized.phone } });
  if (!challenge || challenge.expiresAt <= new Date()) return { success: false, error: t("registrationExpired") };
  const limit = await authRateLimit.limit(`verify_reset_otp_${normalized.ip}_${normalized.phone}`);
  if (!limit.success) return { success: false, error: t("tooManyRequests") };
  if (!(await verifyOtp(normalized.phone, parsedOtp.data))) return { success: false, error: t("invalidOtp") };
  await prisma.passwordResetChallenge.update({ where: { phone: normalized.phone }, data: { verifiedAt: new Date(), otpVerified: true } });
  return { success: true };
}

export async function completePasswordReset(data: { phone: string; password: string; confirmPassword: string }) {
  const t = await getTranslations("Auth");
  const parsed = passwordResetCompletionSchema.safeParse(data);
  const phone = normalizePhoneE164(data.phone);
  if (!parsed.success || !phone) return { success: false, error: t("fieldsRequired") };
  if (parsed.data.password !== parsed.data.confirmPassword) return { success: false, error: t("passwordsDoNotMatch") };
  if (!isPasswordStrong(parsed.data.password)) return { success: false, error: t("weakPassword") };
  const challenge = await prisma.passwordResetChallenge.findUnique({ where: { phone } });
  const verifiedAt = challenge?.verifiedAt;
  if (!challenge || challenge.expiresAt <= new Date() || !verifiedAt || !challenge.otpVerified || Date.now() - verifiedAt.getTime() > challengeTtlMs) return { success: false, error: t("registrationExpired") };
  const password = await bcrypt.hash(parsed.data.password, 10);
  const consumed = await prisma.$transaction(async (tx) => {
    const deletion = await tx.passwordResetChallenge.deleteMany({ where: { phone, expiresAt: { gt: new Date() }, verifiedAt: { not: null }, otpVerified: true } });
    if (!deletion.count) return false;
    const updated = await tx.user.updateMany({ where: { phone }, data: { password } });
    return updated.count === 1;
  });
  return consumed ? { success: true } : { success: false, error: t("registrationExpired") };
}
