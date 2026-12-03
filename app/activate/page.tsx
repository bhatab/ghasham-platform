import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { getCurrentUser } from "@/lib/auth";
import { getPageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMetadata({ page: "signup", path: "/activate", index: false });
}

export default async function ActivatePage() {
  const user = await getCurrentUser();
  if (user) redirect(user.mustChangePassword ? "/change-password" : !user.onboardingCompletedAt && !user.isAdmin && user.permissions === "0" ? "/onboarding" : "/");
  redirect("/login");
}
