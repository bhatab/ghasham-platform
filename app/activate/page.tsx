import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import SignupForm from "@/components/auth/SignupForm";
import { getCurrentUser } from "@/lib/auth";
import { getPageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMetadata({ page: "signup", path: "/activate", index: false });
}

export default async function ActivatePage() {
  const user = await getCurrentUser();
  if (user) redirect(user.mustChangePassword ? "/change-password" : !user.onboardingCompletedAt && !user.isAdmin && user.permissions === "0" ? "/onboarding" : "/");

  const t = await getTranslations("Signup");

  return (
    <main className="min-h-screen bg-background px-5 py-8 text-foreground sm:py-12">
      <div className="mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-5xl items-center justify-center">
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
            <div className="mb-7 lg:hidden">
              <Image src="/brand/logo.svg" alt="Ghasham" width={130} height={58} className="h-11 w-auto object-contain" priority />
            </div>
            <div className="mb-7">
              <h1 className="text-2xl font-black tracking-tight text-foreground sm:text-3xl">{t("title")}</h1>
            </div>
            <SignupForm />
          </div>
        </section>
      </div>
    </main>
  );
}
