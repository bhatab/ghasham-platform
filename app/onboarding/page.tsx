import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import OnboardingFlow from "@/components/onboarding/OnboardingFlow";
import { getCurrentUser } from "@/lib/auth";
import { getCourseDisplayName } from "@/lib/course-code";
import prisma from "@/lib/prisma";
import { getPageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMetadata({ page: "onboarding", path: "/onboarding", index: false });
}

function toDateInput(value: Date | null) {
  return value ? value.toISOString().slice(0, 10) : null;
}

export default async function OnboardingPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.mustChangePassword) redirect("/change-password");
  if (user.isAdmin || user.permissions !== "0" || user.onboardingCompletedAt) redirect("/");

  const courseT = await getTranslations("MyContent");
  const record = await prisma.user.findUnique({
    where: { id: user.id },
    select: {
      activatedCourses: {
        where: { isActive: true },
        orderBy: { activatedAt: "asc" },
        select: {
          id: true,
          periodOneExamDate: true,
          periodTwoExamDate: true,
          course: {
            select: {
              shortCode: true,
              examScheduleIsApproximate: true,
              periodOneApproxExamDate: true,
              periodOneExamWindowStart: true,
              periodOneExamWindowEnd: true,
              periodTwoApproxExamDate: true,
              periodTwoExamWindowStart: true,
              periodTwoExamWindowEnd: true,
            },
          },
        },
      },
    },
  });

  const courses = (record?.activatedCourses ?? []).map((activation) => ({
    activationId: activation.id,
    displayName: getCourseDisplayName(activation.course.shortCode, (key) => courseT(key)),
    examScheduleIsApproximate: activation.course.examScheduleIsApproximate,
    periodOneApproxDate: toDateInput(activation.course.periodOneApproxExamDate),
    periodOneWindowStart: toDateInput(activation.course.periodOneExamWindowStart),
    periodOneWindowEnd: toDateInput(activation.course.periodOneExamWindowEnd),
    periodOneExamDate: toDateInput(activation.periodOneExamDate),
    periodTwoApproxDate: toDateInput(activation.course.periodTwoApproxExamDate),
    periodTwoWindowStart: toDateInput(activation.course.periodTwoExamWindowStart),
    periodTwoWindowEnd: toDateInput(activation.course.periodTwoExamWindowEnd),
    periodTwoExamDate: toDateInput(activation.periodTwoExamDate),
  }));

  if (courses.length === 0) redirect("/store");

  return (
    <OnboardingFlow
      initialFirstName={user.firstName || ""}
      initialLastName={user.lastName || ""}
      initialGender={user.gender}
      initialAvatar={user.avatar}
      initialStep={user.onboardingStep}
      courses={courses}
    />
  );
}
