import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import AvataaarsAvatar from "@/components/avatar/AvataaarsAvatar";
import ProfileAvatarSettings from "@/components/profile/ProfileAvatarSettings";
import ProfileForm from "@/components/profile/ProfileForm";
import ExamDateSettings from "@/components/profile/ExamDateSettings";
import { getCurrentUser } from "@/lib/auth";
import { getCourseDisplayName } from "@/lib/course-code";
import prisma from "@/lib/prisma";
import { getPageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMetadata({ page: "profile", path: "/profile", index: false });
}

export default async function ProfilePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const [t, courseT, onboardingT] = await Promise.all([
    getTranslations("Profile"),
    getTranslations("MyContent"),
    getTranslations("Onboarding"),
  ]);
  const displayName = [user.firstName, user.lastName].filter(Boolean).join(" ");

  const activations = !user.isAdmin && user.permissions === "0"
    ? await prisma.activatedCourses.findMany({
        where: { userId: user.id, isActive: true },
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
      })
    : [];

  const examCourses = activations.map((activation) => ({
    activationId: activation.id,
    displayName: getCourseDisplayName(activation.course.shortCode, (key) => courseT(key)),
    examScheduleIsApproximate: activation.course.examScheduleIsApproximate,
    periodOneApproxDate: activation.course.periodOneApproxExamDate?.toISOString().slice(0, 10) ?? null,
    periodOneWindowStart: activation.course.periodOneExamWindowStart?.toISOString().slice(0, 10) ?? null,
    periodOneWindowEnd: activation.course.periodOneExamWindowEnd?.toISOString().slice(0, 10) ?? null,
    periodOneExamDate: activation.periodOneExamDate?.toISOString().slice(0, 10) ?? null,
    periodTwoApproxDate: activation.course.periodTwoApproxExamDate?.toISOString().slice(0, 10) ?? null,
    periodTwoWindowStart: activation.course.periodTwoExamWindowStart?.toISOString().slice(0, 10) ?? null,
    periodTwoWindowEnd: activation.course.periodTwoExamWindowEnd?.toISOString().slice(0, 10) ?? null,
    periodTwoExamDate: activation.periodTwoExamDate?.toISOString().slice(0, 10) ?? null,
  }));

  const avatarLabels = {
    title: t("changeAvatar"),
    changeAvatar: t("changeAvatar"),
    removeAvatar: t("removeAvatar"),
    saved: t("avatarSaved"),
    removed: t("avatarRemoved"),
    failed: t("updateFailed"),
    skin: t("avatarSkin"),
    hair: t("avatarHair"),
    headHair: t("avatarHeadHair"),
    hairColor: t("avatarHairColor"),
    headwearColor: t("avatarHeadwearColor"),
    faceFeatures: t("avatarFaceFeatures"),
    appearance: t("avatarAppearance"),
    eyes: t("avatarEyes"),
    eyebrows: t("avatarEyebrows"),
    mouth: t("avatarMouth"),
    facialHair: t("avatarFacialHair"),
    accessories: t("avatarAccessory"),
    clothes: t("avatarOutfit"),
    clothesColor: t("avatarOutfitColor"),
    background: t("avatarBackground"),
    randomize: t("randomizeAvatar"),
    save: t("saveAvatar"),
    cancel: t("cancel"),
  };

  return (
    <main className="min-h-screen bg-background">
      <section className="container mx-auto max-w-4xl px-5 py-12 md:px-8">
        <div className="grid gap-6">
          <section className="overflow-hidden rounded-3xl border border-border/70 bg-card p-6 shadow-sm md:p-8">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-4">
                <div className="h-20 w-20 shrink-0 overflow-hidden rounded-3xl border border-border/60 bg-muted shadow-sm">
                  <AvataaarsAvatar avatar={user.avatar} alt={t("avatarAlt")} />
                </div>
                <div className="min-w-0">
                  <h1 className="truncate text-2xl font-black text-foreground">
                    {displayName || t("title")}
                  </h1>
                  <p className="mt-1 text-sm text-muted-foreground">
                    <span dir="ltr">{user.phone}</span>
                  </p>
                </div>
              </div>

              <ProfileAvatarSettings avatar={user.avatar} labels={avatarLabels} />
            </div>
          </section>

          <ExamDateSettings
            courses={examCourses}
            labels={{
              title: t("examDatesTitle"),
              periodOne: onboardingT("periodOne"),
              periodTwo: onboardingT("periodTwo"),
              approximate: onboardingT("approximate"),
              approximateHint: onboardingT("approximateHint"),
              officialRangeHint: onboardingT("officialRangeHint"),
              officialRangeNotSet: onboardingT("officialRangeNotSet"),
              dateNotSet: onboardingT("dateNotSet"),
              dateOutsideRange: onboardingT("dateOutsideRange"),
              save: t("saveExamDates"),
              saved: t("examDatesSaved"),
              failed: t("updateFailed"),
            }}
          />

          <ProfileForm
            firstName={user.firstName || ""}
            lastName={user.lastName || ""}
            phone={user.phone}
            labels={{
              editProfile: t("editProfile"),
              editName: t("editName"),
              passwordTitle: t("passwordTitle"),
              passwordDescription: t("passwordDescription"),
              cancel: t("cancel"),
              firstName: t("firstName"),
              lastName: t("lastName"),
              phoneNumber: t("phoneNumber"),
              currentPassword: t("currentPassword"),
              newPassword: t("newPassword"),
              confirmPassword: t("confirmPassword"),
              saveChanges: t("saveChanges"),
              saved: t("updated"),
              updateFailed: t("updateFailed"),
              passwordSaved: t("passwordSaved"),
              passwordRuleLength: t("passwordRuleLength"),
              passwordRuleUppercase: t("passwordRuleUppercase"),
              passwordRuleLowercase: t("passwordRuleLowercase"),
              passwordRuleNumber: t("passwordRuleNumber"),
              passwordValid: t("passwordValid"),
              passwordInvalid: t("passwordInvalid"),
              passwordMatch: t("passwordMatch"),
              passwordMismatch: t("passwordMismatch"),
              deleteTitle: t("deleteTitle"),
              deleteAccount: t("deleteAccount"),
              deleteConfirmTitle: t("deleteConfirmTitle"),
              deleteGrace: t("deleteGrace"),
              deletePrivacy: t("deletePrivacy"),
              deletePasswordLabel: t("deletePasswordLabel"),
              deletePasswordPlaceholder: t("deletePasswordPlaceholder"),
              deleteFinalButton: t("deleteFinalButton"),
              deleting: t("deleting"),
              deletionScheduled: t("deletionScheduled"),
            }}
          />
        </div>
      </section>
    </main>
  );
}
