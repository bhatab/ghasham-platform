import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";

import StudentAiChat from "@/components/tools/StudentAiChat";
import { OfflinePageGuard } from "@/components/offline/OfflinePageGuard";
import ToolsBackLink from "@/components/tools/ToolsBackLink";
import { getAiAssistantIdentity } from "@/lib/ai/provider";
import { getCurrentUser } from "@/lib/auth";
import { getPrivatePageMetadata } from "@/lib/seo";
import { getSelectedCourseForPage } from "@/lib/courses";
import { requireFeatureEnabled } from "@/lib/feature-gate";

export async function generateMetadata() {
  const [t, locale] = await Promise.all([getTranslations("Tools"), getLocale()]);
  const identity = getAiAssistantIdentity();
  const assistantName = locale.toLowerCase().startsWith("en") ? identity.en : identity.ar;
  return getPrivatePageMetadata(`${t("ai.title")} ${assistantName}`);
}

export default async function ToolsAiPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { selectedCourse } = await getSelectedCourseForPage(user);
  if (!selectedCourse) redirect("/my-content");
  await requireFeatureEnabled("ai-tools", user.id);
  const t = await getTranslations("Tools");
  const identity = getAiAssistantIdentity();
  const assistantName = user.preferredLocale.toLowerCase().startsWith("en") ? identity.en : identity.ar;
  return (
    <main className="min-h-[calc(100vh-80px)] bg-background">
      <section className="container mx-auto max-w-5xl px-5 py-10 lg:px-8">
        <ToolsBackLink label={t("back")} />
        <h1 className="mb-6 mt-3 text-3xl font-black leading-tight">{t("ai.title")} {assistantName}</h1>
        <OfflinePageGuard policy="online-tool" userId={user.id}><StudentAiChat assistantName={assistantName} /></OfflinePageGuard>
      </section>
    </main>
  );
}
