"use server";

import bcrypt from "bcrypt";
import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";

import prisma from "@/lib/prisma";
import { normalizePhoneE164 } from "@/lib/utils";
import { logEvent, maskPhoneForLog } from "@/lib/logger";
import { authRateLimit } from "@/lib/ratelimit";
import { getClientIp } from "@/lib/security/client-ip";
import { hashRefreshToken } from "@/lib/security/refresh-token";
import { createSession, refreshAccessSession } from "@/features/auth/server/session";
import { isSessionUsable } from "@/features/auth/server/session-state";
import { permanentlyDeleteUser } from "@/lib/account-deletion";
import { loginInputSchema } from "@/features/auth/schemas/actions";

export async function checkPhoneAccount(phoneRaw: string) {
  const t = await getTranslations("Auth");
  const phone = normalizePhoneE164(phoneRaw);
  if (!phone) return { success: false, exists: false, error: t("invalidPhoneNumberOrUnSupportedCountry") };

  const ip = await getClientIp();
  const [ipLimit, phoneLimit] = await Promise.all([
    authRateLimit.limit(`account_lookup_ip_${ip}`),
    authRateLimit.limit(`account_lookup_phone_${phone}`),
  ]);
  if (!ipLimit.success || !phoneLimit.success) return { success: false, exists: false, error: t("tooManyRequests") };

  const user = await prisma.user.findUnique({ where: { phone }, select: { id: true } });
  return { success: true, exists: Boolean(user) };
}

export async function login(formData: FormData) {
  const t = await getTranslations("Auth");

  const parsed = loginInputSchema.safeParse({
    phone: formData.get("phone"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { error: t("fieldsRequired"), status: 400 };

  const phone = normalizePhoneE164(parsed.data.phone);
  const password = parsed.data.password;
  if (!phone) return { error: t("invalidCredentials"), status: 401 };

  const ip = await getClientIp();
  const { success: rateLimitOk } = await authRateLimit.limit(`login_${ip}`);
  if (!rateLimitOk) {
    return { error: t("tooManyRequests"), status: 429 };
  }

  const { success: phoneLimitOk } = await authRateLimit.limit(
    `login_phone_${phone}`,
  );
  if (!phoneLimitOk) {
    return { error: t("tooManyRequests"), status: 429 };
  }

  try {
    const user = await prisma.user.findUnique({
      where: { phone },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        phone: true,
        avatar: true,
        preferredLocale: true,
        onboardingCompletedAt: true,
        isAdmin: true,
        permissions: true,
        password: true,
        isActive: true,
        deletionRequestedAt: true,
        deletionScheduledFor: true,
        mustChangePassword: true,
      },
    });

    if (!user) {
      return { error: t("invalidCredentials"), status: 401 };
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      return { error: t("invalidCredentials"), status: 401 };
    }

    const banned = await prisma.bannedUsers.findUnique({
      where: { phone: user.phone },
      select: { id: true },
    });
    if (banned) {
      await logEvent("LOGIN_FAILED", { userId: user.id, reason: "Account banned" });
      return { error: t("accountBanned"), status: 403 };
    }

    if (user.deletionScheduledFor) {
      if (user.deletionScheduledFor <= new Date()) {
        await permanentlyDeleteUser(user.id);
        return { error: t("invalidCredentials"), status: 401 };
      }

      const restoredUser = await prisma.user.update({
        where: { id: user.id },
        data: {
          isActive: true,
          deletionRequestedAt: null,
          deletionScheduledFor: null,
        },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          phone: true,
          avatar: true,
          preferredLocale: true,
          onboardingCompletedAt: true,
          isAdmin: true,
          permissions: true,
          mustChangePassword: true,
        },
      });
      const hasActiveCourse = await prisma.activatedCourses.count({ where: { userId: restoredUser.id, isActive: true, course: { isActive: true } } });
      await logEvent("ACCOUNT_DELETION_CANCELLED", { userId: user.id });
      await createSession(restoredUser);
      return {
        success: true,
        accountRestored: true,
        onboardingRequired: hasActiveCourse > 0 && !user.onboardingCompletedAt && !user.isAdmin && user.permissions === "0",
        passwordChangeRequired: user.mustChangePassword,
      };
    }

    if (!user.isActive) {
      await logEvent("LOGIN_FAILED", { userId: user.id, reason: "Account inactive" });
      return { error: t("accountInactive"), status: 403 };
    }

    await createSession(user);

    const hasActiveCourse = await prisma.activatedCourses.count({ where: { userId: user.id, isActive: true, course: { isActive: true } } });

    return {
      success: true,
      accountRestored: false,
      onboardingRequired: hasActiveCourse > 0 && !user.onboardingCompletedAt && !user.isAdmin && user.permissions === "0",
      passwordChangeRequired: user.mustChangePassword,
    };
  } catch (error: unknown) {
    await logEvent("LOGIN_ERROR", { phone: maskPhoneForLog(phone), error: error instanceof Error ? error.message : String(error) });
    return {
      error: t("serverError"),
      status: 500,
    };
  }
}

export async function logout() {
  const cookieStore = await cookies();
  const refreshToken = cookieStore.get("refresh_token")?.value;

  if (refreshToken) {
    try {
      await prisma.refreshToken.updateMany({
        where: { token: hashRefreshToken(refreshToken) },
        data: { isRevoked: true, revokedBy: "User" },
      });
    } catch (error: unknown) {
      await logEvent("LOGOUT_SESSION_REVOKE_ERROR", {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  cookieStore.delete("access_token");
  cookieStore.delete("refresh_token");

  return { success: true };
}

export async function refreshSession() {
  const cookieStore = await cookies();
  const refreshToken = cookieStore.get("refresh_token")?.value;

  if (!refreshToken) return { refreshed: false, invalidated: false };

  const session = await prisma.refreshToken.findUnique({
    where: { token: hashRefreshToken(refreshToken) },
    select: {
      userId: true,
      isRevoked: true,
      expiresAt: true,
      user: {
        select: {
          isActive: true,
          phone: true,
          deletionScheduledFor: true,
        },
      },
    },
  });

  if (!isSessionUsable(session)) {
    cookieStore.delete("access_token");
    cookieStore.delete("refresh_token");
    return { refreshed: false, invalidated: true };
  }

  const banned = await prisma.bannedUsers.findUnique({
    where: { phone: session.user.phone },
    select: { id: true },
  });
  if (banned) {
    cookieStore.delete("access_token");
    cookieStore.delete("refresh_token");
    await prisma.refreshToken.updateMany({
      where: { userId: session.userId, isRevoked: false },
      data: { isRevoked: true, revokedBy: "Ban" },
    });
    return { refreshed: false, invalidated: true };
  }

  // Keep the opaque refresh token stable for its seven-day lifetime.
  // Rotating it on every access refresh caused concurrent tabs to invalidate
  // each other and was the main source of intermittent "logged out" navigation.
  const accessExpiresAt = await refreshAccessSession(session.userId);
  return { refreshed: true, invalidated: false, accessExpiresAt };
}

