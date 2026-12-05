import { cookies } from "next/headers";
import { cache } from "react";
import { redirect } from "next/navigation";

import type { CurrentUser } from "@/lib/auth";
import prisma from "@/lib/prisma";

export const ACTIVE_COURSE_COOKIE = "active_course_id";

export interface CourseAccessOption {
  id: string;
  shortCode: string;
  isAvailable: boolean;
  isActivated: boolean;
  activationId: string | null;
  examScheduleIsApproximate: boolean;
  periodOneApproxDate: string | null;
  periodOneWindowStart: string | null;
  periodOneWindowEnd: string | null;
  periodOneExamDate: string | null;
  periodTwoApproxDate: string | null;
  periodTwoWindowStart: string | null;
  periodTwoWindowEnd: string | null;
  periodTwoExamDate: string | null;
}

function toDateInput(value: Date | null) {
  return value ? value.toISOString().slice(0, 10) : null;
}

export const getCourseAccessOptions = cache(
  async (user: CurrentUser | null): Promise<CourseAccessOption[]> => {
    const studentUser = Boolean(user && !user.isAdmin && user.permissions === "0");
    const courses = await prisma.availableCourses.findMany({
      where: { isActive: true },
      orderBy: { startingDate: "desc" },
      select: {
        id: true,
        shortCode: true,
        isActive: true,
        examScheduleIsApproximate: true,
        periodOneApproxExamDate: true,
        periodOneExamWindowStart: true,
        periodOneExamWindowEnd: true,
        periodTwoApproxExamDate: true,
        periodTwoExamWindowStart: true,
        periodTwoExamWindowEnd: true,
        activatedCourses: studentUser
          ? {
              where: {
                userId: user!.id,
                isActive: true,
              },
              select: {
                id: true,
                periodOneExamDate: true,
                periodTwoExamDate: true,
              },
              take: 1,
            }
          : false,
      },
    });

    return courses.map((course) => {
      const activation = "activatedCourses" in course ? course.activatedCourses[0] : undefined;
      return {
        id: course.id,
        shortCode: course.shortCode,
        isAvailable: course.isActive,
        isActivated: Boolean(user?.isAdmin) || Boolean(activation),
        activationId: activation?.id ?? null,
        examScheduleIsApproximate: course.examScheduleIsApproximate,
        periodOneApproxDate: toDateInput(course.periodOneApproxExamDate),
        periodOneWindowStart: toDateInput(course.periodOneExamWindowStart),
        periodOneWindowEnd: toDateInput(course.periodOneExamWindowEnd),
        periodOneExamDate: toDateInput(activation?.periodOneExamDate ?? null),
        periodTwoApproxDate: toDateInput(course.periodTwoApproxExamDate),
        periodTwoWindowStart: toDateInput(course.periodTwoExamWindowStart),
        periodTwoWindowEnd: toDateInput(course.periodTwoExamWindowEnd),
        periodTwoExamDate: toDateInput(activation?.periodTwoExamDate ?? null),
      };
    });
  },
);

export const getSelectedCourse = cache(async (user: CurrentUser | null) => {
  const courseOptions = await getCourseAccessOptions(user);
  const cookieCourseId = (await cookies()).get(ACTIVE_COURSE_COOKIE)?.value;
  const activatedCourses = courseOptions.filter((course) => course.isActivated);
  const selectedCourse =
    activatedCourses.find((course) => course.id === cookieCourseId) ??
    activatedCourses[0] ??
    null;

  return {
    courseOptions,
    selectedCourse,
  };
});

export async function getSelectedCourseForPage(user: CurrentUser | null) {
  const selection = await getSelectedCourse(user);
  if (user && !user.isAdmin && user.permissions === "0" && selection.selectedCourse && !user.onboardingCompletedAt) redirect("/onboarding");
  return selection;
}
