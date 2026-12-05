import { BookOpen, Bot, Calculator, ChevronLeft, Search, Video, Timer, Ruler, Atom } from "lucide-react";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { getAiAssistantIdentity } from "@/lib/ai/provider";
import { AiAssistantName } from "@/components/ai/AiAssistantButton";
import { getCurrentUser } from "@/lib/auth";

import { getPrivatePageMetadata } from "@/lib/seo";
import { getSelectedCourseForPage } from "@/lib/courses";
import { OfflineAwareLink } from "@/components/OfflineAwareLink";
import { getFeatureFlagDecision } from "@/lib/feature-flags";

const tools = [
  { key: "questionSearch", href: "/tools/question-search", icon: Search },
  { key: "explanations", href: "/tools/explanations", icon: Video },
  { key: "ai", href: "/tools/ai", icon: Bot },
  { key: "weightedGrade", href: "/tools/weighted-grade", icon: Calculator },
  { key: "studyTimer", href: "/tools/study-timer", icon: Timer },
  { key: "unitConverter", href: "/tools/unit-converter", icon: Ruler },
  { key: "periodicTable", href: "/tools/periodic-table", icon: Atom },
] as const;

export async function generateMetadata() {
  const t = await getTranslations("Tools");
  return getPrivatePageMetadata(t("title"));
}

export default async function ToolsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { selectedCourse } = await getSelectedCourseForPage(user);
  if (!selectedCourse) redirect("/my-content");
  const controlledFeatures = [["question-search", "questionSearch"], ["video-explanations", "explanations"], ["ai-tools", "ai"], ["weighted-grade", "weightedGrade"], ["study-timer", "studyTimer"], ["unit-converter", "unitConverter"], ["periodic-table", "periodicTable"]] as const;
  const decisions = await Promise.all(controlledFeatures.map(async ([flag, item]) => [item, (await getFeatureFlagDecision(flag, user.id)).enabled] as const));
  const enabled = new Map(decisions);
  const controlledKeys = { questionSearch: true, explanations: true, ai: true, weightedGrade: true, studyTimer: true, unitConverter: true, periodicTable: true } as const;
  const visibleTools = tools.filter(({ key }) => !(key in controlledKeys) || enabled.get(key as keyof typeof controlledKeys) === true);
  const t = await getTranslations("Tools");
  const identity = getAiAssistantIdentity();
  const assistantName = user.preferredLocale.toLowerCase().startsWith("en") ? identity.en : identity.ar;

  return (
    <main className="min-h-[calc(100vh-80px)] bg-background">
      <section className="container mx-auto max-w-7xl px-5 py-10 lg:px-8">
        <h1 className="mb-6 text-3xl font-black leading-tight">{t("title")}</h1>
        <div className="grid gap-4 md:grid-cols-2">
          {[...visibleTools, { key: "freeContent" as const, href: "/free-content", icon: BookOpen }].map(({ key, href, icon: Icon }) => (
            <OfflineAwareLink key={key} href={href} className="group flex items-center justify-between gap-4 rounded-2xl border border-border bg-card p-5 shadow-sm transition hover:border-brand/35 hover:shadow-md sm:p-6">
              <div className="flex min-w-0 items-center gap-4">
                <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand/10 text-brand transition group-hover:bg-brand group-hover:text-white"><Icon className="size-5" /></span>
                <h2 className="min-w-0 truncate text-lg font-black">{key === "ai" ? <>{t("ai.title")} <AiAssistantName assistantName={assistantName} /></> : key === "freeContent" ? t("freeContent.title") : t(`${key}.title`)}</h2>
              </div>
              <ChevronLeft className="size-5 shrink-0 text-muted-foreground transition group-hover:-translate-x-0.5 group-hover:text-brand rtl:rotate-0 ltr:rotate-180" />
            </OfflineAwareLink>
          ))}
        </div>
      </section>
    </main>
  );
}
