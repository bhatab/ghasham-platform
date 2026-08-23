import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import Image from "next/image";

import ProfileForm from "@/components/profile/ProfileForm";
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
      <section className="container mx-auto max-w-3xl px-5 py-12 md:px-8">
        <div className="grid gap-6">
          <section className="rounded-3xl border border-border/70 bg-card p-6 shadow-sm md:p-8">
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl bg-brand text-xl font-black text-white">
                <Image
                  src={user.avatar ?? "/avatar.svg"}
                  alt={t("avatarAlt")}
                  width={100}
                  height={100}
                  className="h-full w-full object-cover"
                />
              </div>
              <div>
                <h1 className="text-2xl font-black text-foreground">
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
            labels={{
              editProfile: t("editProfile"),
              editName: t("editName"),
              passwordTitle: t("passwordTitle"),
              cancel: t("cancel"),
              firstName: t("firstName"),
              lastName: t("lastName"),
              phoneNumber: t("phoneNumber"),
              currentPassword: t("currentPassword"),
              newPassword: t("newPassword"),
              confirmPassword: t("confirmPassword"),
              saveChanges: t("saveChanges"),
              saved: t("updated"),
            }}
          />
        </div>
      </section>
    </main>
  );
}
