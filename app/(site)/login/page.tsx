import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { LoginForm } from "@/components/auth/LoginForm";
import { getCurrentUser } from "@/lib/auth";
import { getPageMetadata } from "@/lib/seo";
import { storeCheckoutReturn } from "@/lib/store-checkout-return";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMetadata({ page: "login", path: "/login", index: false });
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const returnTo = storeCheckoutReturn((await searchParams).next);
  if (await getCurrentUser()) redirect(returnTo ?? "/");
  const t = await getTranslations("Login");

  return (
    <main className="flex min-h-[70vh] items-center justify-center bg-background px-5 py-12">
      <section className="w-full max-w-md rounded-3xl border border-border/70 bg-card p-6 shadow-sm sm:p-8">
        <h1 className="text-2xl font-black text-foreground">{t("title")}</h1>
        <div className="mt-6"><LoginForm returnTo={returnTo} /></div>
      </section>
    </main>
  );
}
