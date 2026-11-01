import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { RequiredPasswordChangeForm } from "@/components/auth/RequiredPasswordChangeForm";
import { getCurrentUser } from "@/lib/auth";
import { getPageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMetadata({ page: "changePassword", path: "/change-password", index: false });
}

export default async function RequiredPasswordChangePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!user.mustChangePassword) {
    redirect(user.isAdmin || user.permissions !== "0" ? "/admin" : !user.onboardingCompletedAt ? "/onboarding" : "/");
  }

  const t = await getTranslations("RequiredPasswordChange");

  return (
    <main className="min-h-screen bg-background px-5 py-8 text-foreground sm:py-12">
      <div className="mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-4xl items-center justify-center">
        <section className="grid w-full overflow-hidden rounded-[2rem] border border-border/70 bg-card shadow-xl lg:grid-cols-[.85fr_1.15fr]">
          <div className="hidden bg-brand p-10 text-white lg:flex lg:flex-col lg:justify-between">
            <Image src="/brand/logo-white.svg" alt="Ghasham" width={190} height={86} className="h-16 w-auto object-contain" priority />
            <div className="max-w-sm">
              <p className="text-3xl font-black leading-tight">{t("heroTitle")}</p>
              <p className="mt-4 text-sm leading-7 text-white/80">{t("heroDescription")}</p>
            </div>
            <span aria-hidden="true" />
          </div>
          <div className="p-6 sm:p-9 lg:p-12">
            <div className="mb-7 lg:hidden"><Image src="/brand/logo.svg" alt="Ghasham" width={130} height={58} className="h-11 w-auto object-contain" priority /></div>
            <h1 className="text-2xl font-black tracking-tight sm:text-3xl">{t("title")}</h1>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{t("description")}</p>
            <div className="mt-7">
              <RequiredPasswordChangeForm copy={{
                currentPassword: t("currentPassword"),
                newPassword: t("newPassword"),
                confirmPassword: t("confirmPassword"),
                submit: t("submit"),
                errors: {
                  REQUIRED: t("errorRequired"),
                  MISMATCH: t("errorMismatch"),
                  WEAK: t("errorWeak"),
                  CURRENT_INCORRECT: t("errorCurrentIncorrect"),
                  NOT_REQUIRED: t("errorNotRequired"),
                  FAILED: t("errorFailed"),
                },
              }} />
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
