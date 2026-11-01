import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { getPrivatePageMetadata } from "@/lib/seo";

export async function generateMetadata() {
  const t = await getTranslations("Admin");
  return getPrivatePageMetadata(t("studentsTitle"));
}

export default function LegacyAllowlistPage() {
  redirect("/admin/students");
}
