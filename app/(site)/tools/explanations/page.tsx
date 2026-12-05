import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import ExplanationFinderClient from "@/components/tools/ExplanationFinderClient";
import { OfflinePageGuard } from "@/components/offline/OfflinePageGuard";
import ToolsBackLink from "@/components/tools/ToolsBackLink";
import { getCurrentUser } from "@/lib/auth";
import { getSelectedCourseForPage } from "@/lib/courses";
import { requireFeatureEnabled } from "@/lib/feature-gate";
import prisma from "@/lib/prisma";

import { getPrivatePageMetadata } from "@/lib/seo";

export async function generateMetadata() {
  const t = await getTranslations("Tools");
  return getPrivatePageMetadata(t("explanations.title"));
}

export default async function ExplanationFinderPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { selectedCourse } = await getSelectedCourseForPage(user);
  if (!selectedCourse) redirect("/my-content");
  await requireFeatureEnabled("video-explanations", user.id);
  const t = await getTranslations("Tools");

  const curricula = await prisma.curriculum.findMany({
    where: { courseId: selectedCourse.id, isVisible: true, hasLessons: true, hasExplanations: true },
    orderBy: [{ subject: "asc" }, { sortOrder: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      name: true,
      subject: true,
      sections: {
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        select: {
          id: true,
          title: true,
          lessons: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true, title: true } },
        },
      },
    },
  });
  const lessons = curricula.flatMap((curriculum) => curriculum.sections.flatMap((section) => section.lessons.map((lesson) => ({
    id: lesson.id,
    title: lesson.title,
    sectionId: section.id,
    sectionTitle: section.title,
    curriculumId: curriculum.id,
    curriculumName: curriculum.name,
    subject: curriculum.subject,
  }))));

  return (
    <main className="min-h-[calc(100vh-80px)] bg-background">
      <section className="container mx-auto max-w-7xl px-5 py-10 lg:px-8">
        <ToolsBackLink label={t("back")} />
        <h1 className="mb-6 mt-3 text-3xl font-black leading-tight">{t("explanations.title")}</h1>
        <OfflinePageGuard policy="online-tool" userId={user.id}><ExplanationFinderClient lessons={lessons} /></OfflinePageGuard>
      </section>
    </main>
  );
}
