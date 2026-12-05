import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import StudyTimer from "@/components/tools/StudyTimer";
import ToolsBackLink from "@/components/tools/ToolsBackLink";
import { getCurrentUser } from "@/lib/auth";
import { getSelectedCourseForPage } from "@/lib/courses";
import { getPrivatePageMetadata } from "@/lib/seo";
import { requireFeatureEnabled } from "@/lib/feature-gate";

export async function generateMetadata() {
  const t = await getTranslations("Tools");
  return getPrivatePageMetadata(t("studyTimer.title"));
}

export default async function StudyTimerPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { selectedCourse } = await getSelectedCourseForPage(user);
  if (!selectedCourse) redirect("/my-content");
  await requireFeatureEnabled("study-timer", user.id);
  const t = await getTranslations("Tools");

  return (
    <main className="min-h-[calc(100vh-80px)] bg-background">
      <section className="container mx-auto max-w-7xl px-5 py-10 lg:px-8">
        <ToolsBackLink label={t("back")} />
        <h1 className="mb-6 mt-3 text-3xl font-black leading-tight">{t("studyTimer.title")}</h1>
        <StudyTimer />
      </section>
    </main>
  );
}
