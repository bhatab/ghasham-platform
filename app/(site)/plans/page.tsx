import { redirect } from "next/navigation";

import { getCurrentUser } from "@/lib/auth";
import { getPrivatePageMetadata } from "@/lib/seo";
import { getTranslations } from "next-intl/server";

export async function generateMetadata() {
  const t = await getTranslations("Header");
  return getPrivatePageMetadata(t("plans"));
}

export default async function PlansPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return null;
}
