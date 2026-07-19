"use server";

import bcrypt from "bcrypt";
import { cookies, headers } from "next/headers";
import { getTranslations } from "next-intl/server";
import { userAgent } from "next/server";

import prisma from "@/lib/prisma";
import { normalizePhoneE164, sendOtpToPhone, verifyOtp } from "@/lib/utils";
import { checkStoreOrder } from "@/lib/salla";
import { generateAccessToken, generateRefreshToken } from "@/lib/jwt";
import { logEvent } from "@/lib/logger";

/**
 * Validates password strength.
 * Ensures minimum 8 characters, at least one uppercase letter, one lowercase letter, and one number.
 *
 * @param password The raw password string.
 * @returns True if password meets criteria, otherwise false.
 */
const isPasswordStrong = (password: string): boolean => {
  const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;
  return passwordRegex.test(password);
};

/**
 * Authenticates a user and sets session cookies.
 *
 * @param formData FormData containing 'phone' and 'password'.
 * @returns Result object with success status or error message.
 */
export async function login(formData: FormData) {
  const t = await getTranslations("Auth");

  const phone = formData.get("phone") as string;
  const password = formData.get("password") as string;

  if (!phone || !password) {
    return { error: t("fieldsRequired"), status: 400 };
  }

  try {
    const user = await prisma.user.findUnique({
      where: { phone },
    });

    if (!user) {
      await logEvent("LOGIN_FAILED", { phone, reason: "User not found" });
      return { error: t("invalidCredentials"), status: 401 };
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      await logEvent("LOGIN_FAILED", { phone, reason: "Invalid password" });
      return { error: t("invalidCredentials"), status: 401 };
    }

    if (!user.isActive) {
      await logEvent("LOGIN_FAILED", { phone, reason: "Account inactive" });
      return { error: t("serverError"), status: 401 };
    }

    const tokenPayload = { userId: user.id, isAdmin: user.isAdmin };
    const accessToken = await generateAccessToken(tokenPayload);
    const refreshToken = await generateRefreshToken({ userId: user.id });

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    const headersList = await headers();
    const ua = userAgent({ headers: headersList });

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

    await logEvent("LOGIN_SUCCESS", { phone, userId: user.id });

    return { success: true };
  } catch (error: any) {
    await logEvent("LOGIN_ERROR", { phone, error: error.message });
    return {
      error: t("serverError"),
      status: 500,
    };
  }
}

/**
 * Initiates the registration process by checking the store order and sending an OTP.
 *
 * @param phoneRaw The raw phone number string.
 * @returns Result object with status and potential metadata (e.g., firstName).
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

  const existingUser = await prisma.user.findUnique({
    where: { phone },
  });

  if (existingUser) {
    await logEvent("REGISTRATION_INIT_FAILED", {
      phone,
      reason: "Phone already registered",
    });
    return { success: false, status: 409, error: t("phoneAlreadyRegistered") };
  }

  const sallaData = await checkStoreOrder(phone);

  if (!sallaData) {
    await logEvent("REGISTRATION_INIT_FAILED", {
      phone,
      reason: "No qualified order",
    });
    return { success: false, status: 422, error: t("noQualifiedOrder") };
  }

  try {
    await sendOtpToPhone(phone, "registration");

    await prisma.pendingRegistration.upsert({
      where: { phone },
      update: {
        firstName: sallaData.first_name,
        lastName: sallaData.last_name,
        courseId: sallaData.course_id,
        step: 1,
        expiresAt: new Date(Date.now() + 30 * 60 * 1000), // 30 minutes
      },
      create: {
        phone,
        firstName: sallaData.first_name,
        lastName: sallaData.last_name,
        courseId: sallaData.course_id,
        step: 1,
        expiresAt: new Date(Date.now() + 30 * 60 * 1000), // 30 minutes
      },
    });

    await logEvent("REGISTRATION_INIT_SUCCESS", { phone });

    return {
      success: true,
      status: 200,
      firstName: sallaData.first_name,
    };
  } catch (error: any) {
    await logEvent("REGISTRATION_INIT_ERROR", { phone, error: error.message });
    return { success: false, status: 500, error: t("serverError") };
  }
}

/**
 * Verifies the OTP and advances the registration step to allow password creation.
 *
 * @param phoneRaw The raw phone number string.
 * @param otp The OTP code provided by the user.
 * @returns Result object with success status.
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

  const pendingRegistration = await prisma.pendingRegistration.findUnique({
    where: { phone },
  });

  if (!pendingRegistration) {
    return { success: false, status: 404, error: t("noPendingRegistration") };
  }

  if (pendingRegistration.step !== 1) {
    return { success: false, status: 400, error: t("invalidStep") };
  }

  if (pendingRegistration.expiresAt < new Date()) {
    return { success: false, status: 410, error: t("registrationExpired") };
  }

  const isOtpValid = await verifyOtp(phone, otp);
  if (!isOtpValid) {
    await logEvent("OTP_VERIFICATION_FAILED", { phone, reason: "Invalid OTP" });
    return { success: false, status: 401, error: t("invalidOtp") };
  }

  await prisma.pendingRegistration.update({
    where: { phone },
    data: { step: 2 },
  });

  await logEvent("OTP_VERIFICATION_SUCCESS", { phone });

  return { success: true, status: 200 };
}

/**
 * Finalizes user creation, validates the password, and logs the user in.
 *
 * @param userData Object containing phone and password.
 * @returns Result object with success status or error.
 */
export async function completeRegistration(userData: {
  phone: string;
  password: string;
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

  if (!isPasswordStrong(userData.password)) {
    await logEvent("REGISTRATION_COMPLETE_FAILED", {
      phone,
      reason: "Weak Password",
    });
    return { success: false, status: 400, error: t("weakPassword") };
  }

  const registrationData = await prisma.pendingRegistration.findUnique({
    where: { phone },
  });

  if (!registrationData || registrationData.step !== 2) {
    await logEvent("REGISTRATION_COMPLETE_FAILED", {
      phone,
      reason: "Invalid Flow or Missing Data",
    });
    return { success: false, status: 500, error: t("serverError") };
  }

  try {
    const hashedPassword = await bcrypt.hash(userData.password, 10);

    const newUser = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          phone: phone,
          password: hashedPassword,
          firstName: registrationData.firstName,
          lastName: registrationData.lastName,
          isActive: true,
          isAdmin: false,
        },
      });

      await tx.activatedCourses.create({
        data: {
          userId: user.id,
          courseId: registrationData.courseId,
        },
      });

      await tx.pendingRegistration.delete({ where: { phone } });

      return user;
    });

    await logEvent("REGISTRATION_SUCCESS", { phone, userId: newUser.id });

    const formData = new FormData();
    formData.append("phone", phone);
    formData.append("password", userData.password);

    return await login(formData);
  } catch (error: any) {
    await logEvent("REGISTRATION_ERROR", { phone, error: error.message });
    return { success: false, status: 500, error: "Server Error" };
  }
}
