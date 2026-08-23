"use server";

import bcrypt from "bcrypt";
import { cookies, headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { getLocale, getTranslations } from "next-intl/server";
import { userAgent } from "next/server";

import prisma from "@/lib/prisma";
import { normalizePhoneE164, sendOtpToPhone, verifyOtp } from "@/lib/utils";
import { checkStoreOrder } from "@/lib/salla";
import {
  generateAccessToken,
  generateRefreshToken,
  verifyToken,
} from "@/lib/jwt";
import { logEvent } from "@/lib/logger";
import { authRateLimit, otpRateLimit, sallaRateLimit } from "@/lib/ratelimit";
import { isAvataaarsAvatar } from "@/lib/avataaars";
import {
  ACCOUNT_DELETION_GRACE_DAYS,
  permanentlyDeleteUser,
} from "@/lib/account-deletion";
import {
  deletePendingRegistration,
  getPendingRegistration,
  refreshPendingRegistration,
  savePendingRegistration,
  type PendingRegistrationData,
} from "@/lib/pending-registration";


/**
 * Retrieves the client's IP address.
 *
 * @returns {Promise<string>} The client's IP address.
 */
async function getClientIp(): Promise<string> {
  const headersList = await headers();
  const xForwardedFor = headersList.get("x-forwarded-for");
  if (xForwardedFor) {
    return xForwardedFor.split(",")[0].trim();
  }
  return headersList.get("x-real-ip") || "127.0.0.1";
}

/**
 * Checks if a password is strong enough.
 *
 * @param {string} password - The password to check.
 * @returns {boolean} True if the password is strong, false otherwise.
 */
const isPasswordStrong = (password: string): boolean => {
  const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;
  return passwordRegex.test(password);
};


interface SessionUser {
  id: string;
  firstName: string | null;
  lastName: string | null;
  phone: string;
  avatar: string | null;
  preferredLocale: string;
  isAdmin: boolean;
  permissions: string | null;
}

async function createSession(user: SessionUser) {
  const accessToken = await generateAccessToken({
    userId: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    phone: user.phone,
    avatar: user.avatar,
    isAdmin: user.isAdmin,
    permissions: user.permissions ?? "0",
  });
  const refreshToken = await generateRefreshToken({ userId: user.id });
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const ua = userAgent({ headers: await headers() });

  const activeDevices = await prisma.refreshToken.findMany({
    where: {
      userId: user.id,
      isRevoked: false,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });

  const sessionsToRevoke = activeDevices.slice(0, Math.max(0, activeDevices.length - 2));
  if (sessionsToRevoke.length > 0) {
    await prisma.refreshToken.updateMany({
      where: { id: { in: sessionsToRevoke.map((session) => session.id) } },
      data: { isRevoked: true, revokedBy: "System" },
    });
  }

  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      token: refreshToken,
      deviceName: ua.device.model || "Unknown Device",
      deviceType: ua.device.type || "Unknown Type",
      isRevoked: false,
      expiresAt,
    },
  });

  const cookieStore = await cookies();
  const cookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict" as const,
    path: "/",
  };

  cookieStore.set("access_token", accessToken, {
    ...cookieOptions,
    maxAge: 15 * 60,
  });
  cookieStore.set("refresh_token", refreshToken, {
    ...cookieOptions,
    maxAge: 7 * 24 * 60 * 60,
  });
  cookieStore.set("locale", user.preferredLocale === "en" ? "en" : "ar", {
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 365 * 24 * 60 * 60,
  });
}

/**
 * Logs in a user.
 *
 * @param {FormData} formData - The form data containing the user's phone and password.
 * @returns {Promise<{ success?: boolean; error?: string; status?: number }>} An object containing the login result.
 */
export async function login(formData: FormData) {
  const t = await getTranslations("Auth");

  const phone = normalizePhoneE164(String(formData.get("phone") || ""));
  const password = String(formData.get("password") || "");

  if (!phone || !password) {
    return { error: t("fieldsRequired"), status: 400 };
  }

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
      await logEvent("LOGIN_FAILED", { phone, reason: "Account banned" });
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
        },
      });
      await logEvent("ACCOUNT_DELETION_CANCELLED", { userId: user.id, phone: user.phone });
      await createSession(restoredUser);
      return {
        success: true,
        accountRestored: true,
        onboardingRequired: !user.onboardingCompletedAt && !user.isAdmin && user.permissions === "0",
      };
    }

    if (!user.isActive) {
      await logEvent("LOGIN_FAILED", { phone, reason: "Account inactive" });
      return { error: t("accountInactive"), status: 403 };
    }

    await createSession(user);

    return {
      success: true,
      accountRestored: false,
      onboardingRequired: !user.onboardingCompletedAt && !user.isAdmin && user.permissions === "0",
    };
  } catch (error: unknown) {
    await logEvent("LOGIN_ERROR", { phone, error: error instanceof Error ? error.message : String(error) });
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
        where: { token: refreshToken },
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

/**
 * Refreshes the short-lived access token from the active refresh-token session.
 * This Server Action reads the HttpOnly cookie directly; it never accepts a
 * refresh token from the client.
 */
export async function refreshSession() {
  const cookieStore = await cookies();
  const refreshToken = cookieStore.get("refresh_token")?.value;

  if (!refreshToken) return { refreshed: false, invalidated: false };

  const session = await prisma.refreshToken.findUnique({
    where: { token: refreshToken },
    select: {
      userId: true,
      isRevoked: true,
      expiresAt: true,
      user: {
        select: {
          isActive: true,
          firstName: true,
          lastName: true,
          phone: true,
          avatar: true,
          preferredLocale: true,
          isAdmin: true,
          permissions: true,
        },
      },
    },
  });

  if (
    !session ||
    session.isRevoked ||
    session.expiresAt <= new Date() ||
    !session.user.isActive
  ) {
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

  const accessToken = await generateAccessToken({
    userId: session.userId,
    firstName: session.user.firstName,
    lastName: session.user.lastName,
    phone: session.user.phone,
    avatar: session.user.avatar,
    isAdmin: session.user.isAdmin,
    permissions: session.user.permissions ?? "0",
  });

  cookieStore.set("access_token", accessToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 15 * 60,
  });

  return { refreshed: true, invalidated: false };
}

async function getAuthenticatedUserId() {
  const token = (await cookies()).get("access_token")?.value;
  const payload = token ? await verifyToken(token) : null;
  return payload?.userId || null;
}

export async function disableDevice(deviceId: string) {
  const userId = await getAuthenticatedUserId();
  if (!userId) return { error: "UNAUTHORIZED", status: 401 };

  const result = await prisma.refreshToken.updateMany({
    where: { id: deviceId, userId, isRevoked: false },
    data: { isRevoked: true, revokedBy: "User" },
  });

  revalidatePath("/devices");
  return { success: result.count > 0 };
}

export async function deleteDisabledDevice(deviceId: string) {
  const userId = await getAuthenticatedUserId();
  if (!userId) return { error: "UNAUTHORIZED", status: 401 };

  const result = await prisma.refreshToken.deleteMany({
    where: {
      id: deviceId,
      userId,
      OR: [{ isRevoked: true }, { expiresAt: { lte: new Date() } }],
    },
  });

  revalidatePath("/devices");
  return { success: result.count > 0 };
}

export async function updateProfile(formData: FormData) {
  const t = await getTranslations("Auth");
  const token = (await cookies()).get("access_token")?.value;
  const payload = token ? await verifyToken(token) : null;

  if (!payload?.userId) {
    return { error: t("sessionExpired"), status: 401 };
  }

  const hasNameFields = formData.has("firstName") || formData.has("lastName");
  const firstName = String(formData.get("firstName") || "").trim();
  const lastName = String(formData.get("lastName") || "").trim();
  const currentPassword = String(formData.get("currentPassword") || "");
  const newPassword = String(formData.get("newPassword") || "");
  const confirmPassword = String(formData.get("confirmPassword") || "");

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
    where: { id: payload.userId },
    select: { id: true, password: true, isActive: true },
  });
  if (!user || !user.isActive) {
    return { error: t("sessionExpired"), status: 401 };
  }

  if (newPassword && !(await bcrypt.compare(currentPassword, user.password))) {
    return { error: t("currentPasswordIncorrect"), status: 400 };
  }

  const updatedUser = await prisma.user.update({
    where: { id: user.id },
    data: {
      ...(hasNameFields ? { firstName: firstName || null, lastName: lastName || null } : {}),
      ...(newPassword ? { password: await bcrypt.hash(newPassword, 10) } : {}),
    },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      phone: true,
      avatar: true,
      isAdmin: true,
      permissions: true,
    },
  });

  const accessToken = await generateAccessToken({
    userId: updatedUser.id,
    firstName: updatedUser.firstName,
    lastName: updatedUser.lastName,
    phone: updatedUser.phone,
    avatar: updatedUser.avatar,
    isAdmin: updatedUser.isAdmin,
    permissions: updatedUser.permissions ?? "0",
  });
  (await cookies()).set("access_token", accessToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 15 * 60,
  });

  revalidatePath("/");
  revalidatePath("/profile");
  return { success: true };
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

  const updatedUser = await prisma.user.update({
    where: { id: user.id },
    data: { avatar },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      phone: true,
      avatar: true,
      isAdmin: true,
      permissions: true,
    },
  });

  const accessToken = await generateAccessToken({
    userId: updatedUser.id,
    firstName: updatedUser.firstName,
    lastName: updatedUser.lastName,
    phone: updatedUser.phone,
    avatar: updatedUser.avatar,
    isAdmin: updatedUser.isAdmin,
    permissions: updatedUser.permissions ?? "0",
  });
  (await cookies()).set("access_token", accessToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 15 * 60,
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
    phone: user.phone,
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
export async function initiateRegistration(phoneRaw: string) {
  const t = await getTranslations("Auth");

  const phone = normalizePhoneE164(phoneRaw);
  if (!phone) {
    return {
      success: false,
      status: 400,
      error: t("invalidPhoneNumberOrUnSupportedCountry"),
    };
  }

  const ip = await getClientIp();
  const { success: ipLimitOk } = await authRateLimit.limit(`activation_ip_${ip}`);
  if (!ipLimitOk) {
    return { success: false, status: 429, error: t("tooManyRequests") };
  }

  const existingUser = await prisma.user.findUnique({
    where: { phone },
    select: { id: true },
  });

  if (existingUser) {
    return { success: false, status: 409, error: t("phoneAlreadyRegistered") };
  }

  let courseShortCodes: string[] = [];
  let firstName = "";
  let lastName = "";

  const dataFromDB = await prisma.knownAllowed.findUnique({
    where: { phone },
    select: { firstName: true, lastName: true, courseShortCode: true },
  });

  if (dataFromDB) {
    firstName = dataFromDB.firstName || "";
    lastName = dataFromDB.lastName || "";

    if (dataFromDB.courseShortCode) {
      courseShortCodes = dataFromDB.courseShortCode
        .split(",")
        .map((code) => code.trim())
        .filter(Boolean);
    }
  }

  let sallaData = null;
  if (!dataFromDB) {
    const { success: sallaLimitOk } = await sallaRateLimit.limit(
      `salla_${phone}`,
    );

    if (sallaLimitOk) {
      sallaData = await checkStoreOrder(phone);
    }
  }

  if (!dataFromDB && !sallaData) {
    return { success: false, status: 422, error: t("noQualifiedOrder") };
  }

  const finalFirstName = firstName || sallaData?.first_name || "";
  const finalLastName = lastName || sallaData?.last_name || "";

  const joinedCourseIdSet = new Set<string>();
  if (courseShortCodes.length > 0) {
    const matchedCourses = await prisma.availableCourses.findMany({
      where: {
        shortCode: { in: courseShortCodes },
        isActive: true,
      },
      select: { id: true },
    });
    for (const course of matchedCourses) joinedCourseIdSet.add(course.id);
  }

  for (const courseId of sallaData?.course_ids ?? []) joinedCourseIdSet.add(courseId);
  if (sallaData?.course_id) joinedCourseIdSet.add(sallaData.course_id);

  if (joinedCourseIdSet.size === 0) {
    return { success: false, status: 422, error: t("noQualifiedOrder") };
  }

  const joinedCourseIds = Array.from(joinedCourseIdSet).join(",");

  const otpDecision = await otpRateLimit.limit(`activation_otp_${phone}`);
  if (!otpDecision.success) {
    return {
      success: false,
      status: 429,
      error: t("waitBeforeResend"),
      retryAfter: Math.max(1, Math.ceil((otpDecision.reset - Date.now()) / 1000)),
    };
  }

  try {
    const otpSent = await sendOtpToPhone(phone, "registration");
    if (!otpSent) {
      return { success: false, status: 502, error: t("otpSendFailed") };
    }

    const registrationPayload: PendingRegistrationData = {
      firstName: finalFirstName,
      lastName: finalLastName,
      courseId: joinedCourseIds,
      step: 1,
    };

    await savePendingRegistration(phone, registrationPayload);

    return {
      success: true,
      status: 200,
      firstName: finalFirstName,
      retryAfter: 120,
    };
  } catch (error: unknown) {
    await logEvent("REGISTRATION_INIT_ERROR", { phone, error: error instanceof Error ? error.message : String(error) });
    return { success: false, status: 500, error: t("serverError") };
  }
}

/**
 * Resends the OTP for a user's registration.
 *
 * @param {string} phoneRaw - The phone number of the user.
 * @returns {Promise<{ success?: boolean; error?: string; status?: number }>} An object containing the resend OTP result.
 */
export async function resendOtpForRegistration(
  phoneRaw: string,
  method: "sms" | "whatsapp" = "sms",
) {
  const t = await getTranslations("Auth");
  const deliveryMethod: "sms" | "whatsapp" = method === "whatsapp" ? "whatsapp" : "sms";

  const phone = normalizePhoneE164(phoneRaw);
  if (!phone) {
    return {
      success: false,
      status: 400,
      error: t("invalidPhoneNumberOrUnSupportedCountry"),
    };
  }

  const ip = await getClientIp();
  const { success: ipLimitOk } = await authRateLimit.limit(`activation_resend_ip_${ip}`);
  if (!ipLimitOk) {
    return { success: false, status: 429, error: t("tooManyRequests") };
  }

  const pendingData = await getPendingRegistration(phone);
  if (!pendingData) {
    return { success: false, status: 404, error: t("noPendingRegistration") };
  }

  const otpDecision = await otpRateLimit.limit(`activation_otp_${phone}`);
  if (!otpDecision.success) {
    return {
      success: false,
      status: 429,
      error: t("waitBeforeResend"),
      retryAfter: Math.max(1, Math.ceil((otpDecision.reset - Date.now()) / 1000)),
    };
  }

  try {
    const otpSent = await sendOtpToPhone(phone, "registration", deliveryMethod);
    if (!otpSent) {
      return { success: false, status: 502, error: t("otpSendFailed") };
    }

    await refreshPendingRegistration(phone);

    return { success: true, status: 200, retryAfter: 120 };
  } catch (error: unknown) {
    await logEvent("RESEND_OTP_ERROR", { phone, error: error instanceof Error ? error.message : String(error) });
    return { success: false, status: 500, error: t("serverError") };
  }
}

/**
 * Verifies the OTP for a user's registration.
 *
 * @param {string} phoneRaw - The phone number of the user.
 * @param {string} otp - The One-Time Password (OTP) to verify.
 * @returns {Promise<{ success?: boolean; error?: string; status?: number }>} An object containing the OTP verification result.
 */
export async function verifyOtpForRegistration(phoneRaw: string, otp: string) {
  const t = await getTranslations("Auth");

  const phone = normalizePhoneE164(phoneRaw);
  if (!phone) {
    return {
      success: false,
      status: 400,
      error: t("invalidPhoneNumberOrUnSupportedCountry"),
    };
  }

  const ip = await getClientIp();
  const { success: rateLimitOk } = await authRateLimit.limit(
    `verify_otp_${ip}_${phone}`,
  );
  if (!rateLimitOk) {
    return { success: false, status: 429, error: t("tooManyRequests") };
  }

  const pendingData = await getPendingRegistration(phone);
  if (!pendingData) {
    return { success: false, status: 410, error: t("registrationExpired") };
  }

  if (pendingData.step !== 1) {
    return { success: false, status: 400, error: t("invalidStep") };
  }

  const isOtpValid = await verifyOtp(phone, otp);
  if (!isOtpValid) {
    return { success: false, status: 401, error: t("invalidOtp") };
  }

  pendingData.step = 2;
  await savePendingRegistration(phone, pendingData, true);

  return { success: true, status: 200 };
}

/**
 * Completes the registration process for a user.
 *
 * @param {Object} userData - An object containing the user's phone number and password.
 * @returns {Promise<{ success?: boolean; error?: string; status?: number }>} An object containing the registration completion result.
 */
export async function completeRegistration(userData: {
  phone: string;
  password: string;
  confirmPassword: string;
}) {
  const t = await getTranslations("Auth");

  const phone = normalizePhoneE164(userData.phone);
  if (!phone) {
    return {
      success: false,
      status: 400,
      error: t("invalidPhoneNumberOrUnSupportedCountry"),
    };
  }

  if (userData.password !== userData.confirmPassword) {
    return { success: false, status: 400, error: t("passwordsDoNotMatch") };
  }

  if (!isPasswordStrong(userData.password)) {
    return { success: false, status: 400, error: t("weakPassword") };
  }

  const registrationData = await getPendingRegistration(phone);
  if (!registrationData) {
    await logEvent("REGISTRATION_COMPLETE_FAILED", {
      phone,
      reason: "No registration data found or expired",
    });
    return { success: false, status: 410, error: t("registrationExpired") };
  }

  if (registrationData.step !== 2) {
    await logEvent("REGISTRATION_COMPLETE_FAILED", {
      phone,
      reason: "Invalid Step Flow",
    });
    return { success: false, status: 400, error: t("invalidStep") };
  }

  try {
    const hashedPassword = await bcrypt.hash(userData.password, 10);
    const preferredLocale = (await getLocale()) === "en" ? "en" : "ar";

    const user = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          phone,
          password: hashedPassword,
          firstName: registrationData.firstName,
          lastName: registrationData.lastName,
          isActive: true,
          isAdmin: false,
          preferredLocale,
          onboardingStep: 0,
        },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          phone: true,
          avatar: true,
          preferredLocale: true,
          isAdmin: true,
          permissions: true,
        },
      });

      const courseIds = registrationData.courseId
        ? registrationData.courseId
            .split(",")
            .map((id) => id.trim())
            .filter(Boolean)
        : [];

      if (courseIds.length > 0) {
        await tx.activatedCourses.createMany({
          data: courseIds.map((courseId) => ({
            userId: user.id,
            courseId: courseId,
          })),
          skipDuplicates: true,
        });
      }

      return user;
    });

    await deletePendingRegistration(phone);
    await createSession(user);

    return { success: true, status: 200 };
  } catch (error: unknown) {
    await logEvent("REGISTRATION_ERROR", { phone, error: error instanceof Error ? error.message : String(error) });
    return { success: false, status: 500, error: t("serverError") };
  }
}
