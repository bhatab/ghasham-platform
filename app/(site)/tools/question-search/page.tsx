import { getTranslations } from "next-intl/server";

import QuestionSearchClient from "@/components/tools/QuestionSearchClient";
import { OfflinePageGuard } from "@/components/offline/OfflinePageGuard";
import ToolsBackLink from "@/components/tools/ToolsBackLink";
import { getCurrentUser } from "@/lib/auth";
import { getSelectedCourseForPage } from "@/lib/courses";
import { requireFeatureEnabled } from "@/lib/feature-gate";
import { redirect } from "next/navigation";

import { getPrivatePageMetadata } from "@/lib/seo";

export async function generateMetadata() {
  const t = await getTranslations("Tools");
  return getPrivatePageMetadata(t("questionSearch.title"));
}

export default async function QuestionSearchPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { selectedCourse } = await getSelectedCourseForPage(user);
  if (!selectedCourse) redirect("/my-content");
  await requireFeatureEnabled("question-search", user.id);
  const t = await getTranslations("Tools");
  return (
    <main className="min-h-[calc(100vh-80px)] bg-background">
      <section className="container mx-auto max-w-7xl px-5 py-10 lg:px-8">
        <ToolsBackLink label={t("back")} />
        <h1 className="mb-6 mt-3 text-3xl font-black leading-tight text-foreground">{t("questionSearch.title")}</h1>
        <OfflinePageGuard policy="online-tool" userId={user.id}><QuestionSearchClient /></OfflinePageGuard>
      </section>
    </main>
  );
}
