import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { getPrivatePageMetadata } from "@/lib/seo";

export async function generateMetadata() {
  const t = await getTranslations("Seo");
  return getPrivatePageMetadata(t("signup.title"));
}

export default function LegacySignupPage() {
  redirect("/activate");
}
