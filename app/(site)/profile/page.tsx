import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import ProfileForm from "@/components/profile/ProfileForm";
import AvataaarsAvatar from "@/components/avatar/AvataaarsAvatar";
import { getCurrentUser } from "@/lib/auth";
import { getPageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMetadata({ page: "profile", path: "/profile", index: false });
}

export default async function ProfilePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const t = await getTranslations("Profile");
  const displayName = [user.firstName, user.lastName].filter(Boolean).join(" ");

  return (
    <main className="min-h-screen bg-background">
      <section className="container mx-auto max-w-4xl px-5 py-12 md:px-8">
        <div className="grid gap-6">
          <section className="overflow-hidden rounded-3xl border border-border/70 bg-card p-6 shadow-sm md:p-8">
            <div className="flex items-center gap-4">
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
          </section>

          <ProfileForm
            firstName={user.firstName || ""}
            lastName={user.lastName || ""}
            phone={user.phone}
            avatar={user.avatar}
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
              avatarTitle: t("avatarTitle"),
              avatarDescription: t("avatarDescription"),
              changeAvatar: t("changeAvatar"),
              removeAvatar: t("removeAvatar"),
              avatarRemoved: t("avatarRemoved"),
              randomizeAvatar: t("randomizeAvatar"),
              avatarSkin: t("avatarSkin"),
              avatarHair: t("avatarHair"),
              avatarHairColor: t("avatarHairColor"),
              avatarHeadwearColor: t("avatarHeadwearColor"),
              avatarEyes: t("avatarEyes"),
              avatarEyebrows: t("avatarEyebrows"),
              avatarMouth: t("avatarMouth"),
              avatarFacialHair: t("avatarFacialHair"),
              avatarOutfit: t("avatarOutfit"),
              avatarOutfitColor: t("avatarOutfitColor"),
              avatarAccessory: t("avatarAccessory"),
              avatarBackground: t("avatarBackground"),
              saveAvatar: t("saveAvatar"),
              avatarSaved: t("avatarSaved"),
              deleteTitle: t("deleteTitle"),
              deleteDescription: t("deleteDescription"),
              deleteAccount: t("deleteAccount"),
              deleteConfirmTitle: t("deleteConfirmTitle"),
              deleteConfirmDescription: t("deleteConfirmDescription"),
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
