import { getLocale, getTranslations } from "next-intl/server";
import { OfflineModePanel } from "@/components/offline/OfflineModePanel";
import { getPrivatePageMetadata } from "@/lib/seo";
import { getCurrentUser } from "@/lib/auth";
import { redirect } from "next/navigation";

export async function generateMetadata() {
  const t = await getTranslations("Offline");
  return getPrivatePageMetadata(t("title"));
}

export default async function OfflinePage() {
  const [locale, user] = await Promise.all([getLocale(), getCurrentUser()]);
  if (!user) redirect("/login");
  return <div className="container mx-auto px-4 py-8 sm:px-6"><OfflineModePanel locale={locale} userId={user.id} /></div>;
}
