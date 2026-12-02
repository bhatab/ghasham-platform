"use server";

import bcrypt from "bcrypt";
import { getLocale, getTranslations } from "next-intl/server";

import prisma from "@/lib/prisma";
import { normalizePhoneE164, sendOtpToPhone, verifyOtp } from "@/lib/utils";
import { checkStoreOrder } from "@/lib/salla";
import { logEvent, maskPhoneForLog } from "@/lib/logger";
import { isPasswordStrong } from "@/lib/password";
import { authRateLimit, otpRateLimit, sallaRateLimit } from "@/lib/ratelimit";
import { getClientIp } from "@/lib/security/client-ip";
import { createSession } from "@/features/auth/server/session";
import { otpInputSchema, phoneInputSchema, registrationCompletionSchema } from "@/features/auth/schemas/actions";
import {
  deletePendingRegistration,
  getPendingRegistration,
  refreshPendingRegistration,
  savePendingRegistration,
  type PendingRegistrationData,
} from "@/lib/pending-registration";

export async function initiateRegistration(phoneRaw: string) {
  const t = await getTranslations("Auth");

  const parsedPhone = phoneInputSchema.safeParse(phoneRaw);
  const phone = parsedPhone.success ? normalizePhoneE164(parsedPhone.data) : null;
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
    const otpSent = await sendOtpToPhone(phone, "registration", "whatsapp");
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
      lastName: finalLastName,
      retryAfter: 120,
    };
  } catch (error: unknown) {
    await logEvent("REGISTRATION_INIT_ERROR", { phone: maskPhoneForLog(phone), error: error instanceof Error ? error.message : String(error) });
    return { success: false, status: 500, error: t("serverError") };
  }
}

export async function resendOtpForRegistration(
  phoneRaw: string,
  method: "sms" | "whatsapp" = "sms",
) {
  const t = await getTranslations("Auth");
  const deliveryMethod: "sms" | "whatsapp" = method === "whatsapp" ? "whatsapp" : "sms";

  const parsedPhone = phoneInputSchema.safeParse(phoneRaw);
  const phone = parsedPhone.success ? normalizePhoneE164(parsedPhone.data) : null;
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
    await logEvent("RESEND_OTP_ERROR", { phone: maskPhoneForLog(phone), error: error instanceof Error ? error.message : String(error) });
    return { success: false, status: 500, error: t("serverError") };
  }
}

export async function verifyOtpForRegistration(phoneRaw: string, otp: string) {
  const t = await getTranslations("Auth");
  const parsedOtp = otpInputSchema.safeParse(otp);
  if (!parsedOtp.success) return { success: false, status: 400, error: t("invalidOtp") };

  const parsedPhone = phoneInputSchema.safeParse(phoneRaw);
  const phone = parsedPhone.success ? normalizePhoneE164(parsedPhone.data) : null;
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

  const isOtpValid = await verifyOtp(phone, parsedOtp.data);
  if (!isOtpValid) {
    return { success: false, status: 401, error: t("invalidOtp") };
  }

  pendingData.step = 2;
  await savePendingRegistration(phone, pendingData, true);

  return { success: true, status: 200 };
}

export async function completeRegistration(userData: {
  phone: string;
  password: string;
  confirmPassword: string;
  firstName: string;
  lastName: string;
  gender?: "male" | "female" | null;
}) {
  const t = await getTranslations("Auth");

  const parsedUserData = registrationCompletionSchema.safeParse(userData);
  if (!parsedUserData.success) return { success: false, status: 400, error: t("fieldsRequired") };

  const phone = normalizePhoneE164(parsedUserData.data.phone);
  if (!phone) {
    return {
      success: false,
      status: 400,
      error: t("invalidPhoneNumberOrUnSupportedCountry"),
    };
  }

  if (parsedUserData.data.password !== parsedUserData.data.confirmPassword) {
    return { success: false, status: 400, error: t("passwordsDoNotMatch") };
  }

  if (!isPasswordStrong(parsedUserData.data.password)) {
    return { success: false, status: 400, error: t("weakPassword") };
  }

  const registrationData = await getPendingRegistration(phone);
  if (!registrationData) {
    await logEvent("REGISTRATION_COMPLETE_FAILED", {
      phone: maskPhoneForLog(phone),
      reason: "No registration data found or expired",
    });
    return { success: false, status: 410, error: t("registrationExpired") };
  }

  if (registrationData.step !== 2) {
    await logEvent("REGISTRATION_COMPLETE_FAILED", {
      phone: maskPhoneForLog(phone),
      reason: "Invalid Step Flow",
    });
    return { success: false, status: 400, error: t("invalidStep") };
  }

  try {
    const hashedPassword = await bcrypt.hash(parsedUserData.data.password, 10);
    const preferredLocale = (await getLocale()) === "en" ? "en" : "ar";

    const user = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          phone,
          password: hashedPassword,
          firstName: parsedUserData.data.firstName,
          lastName: parsedUserData.data.lastName,
          gender: parsedUserData.data.gender ?? null,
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
    await logEvent("REGISTRATION_ERROR", { phone: maskPhoneForLog(phone), error: error instanceof Error ? error.message : String(error) });
    return { success: false, status: 500, error: t("serverError") };
  }
}
