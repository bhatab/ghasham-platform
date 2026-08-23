import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import SignupForm from "@/components/auth/SignupForm";
import { getCurrentUser } from "@/lib/auth";
import { getPageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMetadata({ page: "signup", path: "/signup", index: false });
}

export default async function SignupPage() {
  if (await getCurrentUser()) redirect("/");
  const t = await getTranslations("Signup");

  return (
    <main className="flex min-h-[70vh] items-center justify-center bg-background px-5 py-12">
      <section className="w-full max-w-md rounded-3xl border border-border/70 bg-card p-6 shadow-sm sm:p-8">
        <h1 className="text-2xl font-black text-foreground">{t("title")}</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">{t("description")}</p>
        <div className="mt-6"><SignupForm /></div>
      </section>
    </main>
  );
}
