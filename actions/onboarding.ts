"use server";

import { revalidatePath } from "next/cache";

import { getCurrentUser } from "@/lib/auth";
import prisma from "@/lib/prisma";

const MAX_NAME_LENGTH = 80;
const allowedGender = new Set(["male", "female"]);

async function requireStudent() {
  const user = await getCurrentUser();
  if (!user || user.isAdmin || user.permissions !== "0") return null;
  return user;
}

function cleanName(value: string) {
  return value.trim().replace(/\s+/g, " ").slice(0, MAX_NAME_LENGTH);
}

function parseDate(value: string | null | undefined) {
  if (!value) return null;
  const date = new Date(`${value}T12:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export async function saveOnboardingIdentity(input: {
  firstName: string;
  lastName: string;
  gender?: string | null;
}) {
  const user = await requireStudent();
  if (!user) return { success: false, error: "UNAUTHORIZED" };

  const firstName = cleanName(input.firstName);
  const lastName = cleanName(input.lastName);
  const gender = input.gender && allowedGender.has(input.gender) ? input.gender : null;

  if (!firstName || !lastName) return { success: false, error: "NAME_REQUIRED" };

  await prisma.user.update({
    where: { id: user.id },
    data: {
      firstName,
      lastName,
      gender,
      onboardingStep: Math.max(user.onboardingStep, 1),
    },
  });

  revalidatePath("/onboarding");
  return { success: true };
}

export async function saveOnboardingAvatar(avatar: string | null) {
  const user = await requireStudent();
  if (!user) return { success: false, error: "UNAUTHORIZED" };

  const normalized = avatar?.trim() || null;
  if (normalized && normalized.length > 4_000) return { success: false, error: "INVALID_AVATAR" };

  await prisma.user.update({
    where: { id: user.id },
    data: {
      avatar: normalized,
      onboardingStep: Math.max(user.onboardingStep, 2),
    },
  });

  revalidatePath("/onboarding");
  return { success: true };
}

export async function setOnboardingProgress(step: 0 | 1 | 2) {
  const user = await requireStudent();
  if (!user) return { success: false, error: "UNAUTHORIZED" };
  if (user.onboardingCompletedAt) return { success: true };

  await prisma.user.update({
    where: { id: user.id },
    data: { onboardingStep: step },
    select: { id: true },
  });

  revalidatePath("/onboarding");
  return { success: true };
}

type ExamDateInput = Array<{
  activationId: string;
  periodOne?: string | null;
  periodTwo?: string | null;
}>;

function dateWithinWindow(date: Date, start: Date | null, end: Date | null) {
  if (!start || !end) return false;
  return date.getTime() >= start.getTime() && date.getTime() <= end.getTime();
}

async function applyExamDates(userId: string, examDates: ExamDateInput) {
  const requested = new Map(examDates.map((item) => [item.activationId, item]));
  const activations = await prisma.activatedCourses.findMany({
    where: { userId, isActive: true },
    select: {
      id: true,
      course: {
        select: {
          examScheduleIsApproximate: true,
          periodOneExamWindowStart: true,
          periodOneExamWindowEnd: true,
          periodTwoExamWindowStart: true,
          periodTwoExamWindowEnd: true,
        },
      },
    },
  });

  for (const activation of activations) {
    const item = requested.get(activation.id);
    if (!item || activation.course.examScheduleIsApproximate) continue;

    const periodOne = parseDate(item.periodOne);
    const periodTwo = parseDate(item.periodTwo);

    if (item.periodOne && (!periodOne || !dateWithinWindow(periodOne, activation.course.periodOneExamWindowStart, activation.course.periodOneExamWindowEnd))) {
      return { success: false as const, error: "DATE_OUT_OF_RANGE" as const };
    }
    if (item.periodTwo && (!periodTwo || !dateWithinWindow(periodTwo, activation.course.periodTwoExamWindowStart, activation.course.periodTwoExamWindowEnd))) {
      return { success: false as const, error: "DATE_OUT_OF_RANGE" as const };
    }

    await prisma.activatedCourses.update({
      where: { id: activation.id },
      data: {
        periodOneExamDate: periodOne,
        periodTwoExamDate: periodTwo,
      },
    });
  }

  return { success: true as const };
}

export async function saveStudentExamDates(examDates: ExamDateInput) {
  const user = await requireStudent();
  if (!user) return { success: false, error: "UNAUTHORIZED" };
  const result = await applyExamDates(user.id, examDates);
  if (!result.success) return result;
  revalidatePath("/my-content");
  return { success: true };
}

export async function completeOnboarding(input: {
  examDates?: ExamDateInput;
}) {
  const user = await requireStudent();
  if (!user) return { success: false, error: "UNAUTHORIZED" };

  const examDateResult = await applyExamDates(user.id, input.examDates ?? []);
  if (!examDateResult.success) return examDateResult;

  await prisma.user.update({
    where: { id: user.id },
    data: {
      onboardingStep: 3,
      onboardingCompletedAt: new Date(),
    },
  });

  revalidatePath("/");
  revalidatePath("/profile");
  revalidatePath("/my-content");
  revalidatePath("/onboarding");
  return { success: true };
}

export async function completeProductTour() {
  const user = await requireStudent();
  if (!user) return { success: false, error: "UNAUTHORIZED" };

  await prisma.user.update({
    where: { id: user.id },
    data: { tourCompletedAt: new Date() },
    select: { id: true },
  });

  return { success: true };
}
