import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import ScientificCalculator from "@/components/tools/ScientificCalculator";
import ToolsBackLink from "@/components/tools/ToolsBackLink";
import { getCurrentUser } from "@/lib/auth";
import { getSelectedCourse } from "@/lib/courses";
import { getPrivatePageMetadata } from "@/lib/seo";

export async function generateMetadata() {
  const t = await getTranslations("Tools");
  return getPrivatePageMetadata(t("scientificCalculator.title"));
}

export default async function ScientificCalculatorPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { selectedCourse } = await getSelectedCourse(user);
  if (!selectedCourse) redirect("/my-content");
  const t = await getTranslations("Tools");
  return <main className="min-h-[calc(100vh-80px)] bg-background"><section className="container mx-auto max-w-7xl px-5 py-10 lg:px-8"><ToolsBackLink label={t("back")} /><h1 className="mb-6 mt-3 text-3xl font-black leading-tight">{t("scientificCalculator.title")}</h1><ScientificCalculator /></section></main>;
}
