import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import ToolsBackLink from "@/components/tools/ToolsBackLink";
import WeightedGradeCalculator from "@/components/tools/WeightedGradeCalculator";
import { getCurrentUser } from "@/lib/auth";
import { getSelectedCourse } from "@/lib/courses";
import prisma from "@/lib/prisma";

import { getPrivatePageMetadata } from "@/lib/seo";
import { requireFeatureEnabled } from "@/lib/feature-gate";

export async function generateMetadata() {
  const t = await getTranslations("Tools");
  return getPrivatePageMetadata(t("weightedGrade.title"));
}

export default async function WeightedGradePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { selectedCourse } = await getSelectedCourse(user);
  if (!selectedCourse) redirect("/my-content");
  await requireFeatureEnabled("weighted-grade", user.id);
  const [t, universities] = await Promise.all([
    getTranslations("Tools"),
    prisma.weightedUniversity.findMany({ where: { isActive: true }, select: { id: true, nameAr: true, nameEn: true, logoMimeType: true, academicYear: true, sourceUrl: true, updatedAt: true, rules: true }, orderBy: { nameAr: "asc" } }),
  ]);
  const universityOptions = universities.map((university) => ({
    id: university.id,
    nameAr: university.nameAr,
    nameEn: university.nameEn,
    logoUrl: university.logoMimeType ? `/api/weighted-universities/${university.id}/logo?v=${university.updatedAt.getTime()}` : null,
    academicYear: university.academicYear,
    sourceUrl: university.sourceUrl,
    rules: university.rules.map((rule) => ({ gender: rule.gender, track: rule.track, highSchool: rule.highSchool, qudurat: rule.qudurat, tahsili: rule.tahsili, step: rule.step, noteAr: rule.noteAr, noteEn: rule.noteEn })),
  }));
  return (
    <main className="min-h-[calc(100vh-80px)] bg-background">
      <section className="container mx-auto max-w-7xl px-5 py-10 lg:px-8">
        <ToolsBackLink label={t("back")} />
        <h1 className="mb-6 mt-3 text-3xl font-black leading-tight">{t("weightedGrade.title")}</h1>
        <WeightedGradeCalculator universities={universityOptions} preferredGender={user.gender} />
      </section>
    </main>
  );
}
