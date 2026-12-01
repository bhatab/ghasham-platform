import type { ReactNode } from "react";
import Link from "next/link";
import { BookOpen, ChevronLeft, ClipboardCheck, ExternalLink, FileCheck2, PlayCircle, ShoppingBag } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { getCurrentUser } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { siteConfig } from "@/lib/site-config";
import { OfflinePageGuard } from "@/components/offline/OfflinePageGuard";

export async function generateMetadata() {
  const t = await getTranslations("FreeContent");
  return { title: t("title"), description: t("description") };
}

export default async function FreeContentPage() {
  const [t, user] = await Promise.all([getTranslations("FreeContent"), getCurrentUser()]);

  const [books, explanations, tests, activeCourseCount] = await Promise.all([
    prisma.freeBook.findMany({
      where: { isVisible: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true, title: true, filePath: true, externalUrl: true },
    }),
    prisma.freeExplanation.findMany({
      where: { isVisible: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true, name: true, externalUrl: true },
    }),
    prisma.freeTestSource.findMany({
      where: {
        isVisible: true,
        kind: "course_curriculum",
        OR: [{ trainingEnabled: true }, { mockEnabled: true }],
      },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true, title: true, trainingEnabled: true, mockEnabled: true },
    }),
    user
      ? prisma.activatedCourses.count({
          where: { userId: user.id, isActive: true, course: { isActive: true } },
        })
      : Promise.resolve(0),
  ]);
  const showUpsell = !user || activeCourseCount === 0;
  const trainingTests = tests.filter((test) => test.trainingEnabled);
  const mockTests = tests.filter((test) => test.mockEnabled);

  return (
    <main className="min-h-[calc(100vh-80px)] bg-background">
      <section className="container mx-auto max-w-7xl px-5 py-10 lg:px-8">
        <h1 className="mb-6 text-3xl font-black leading-tight text-foreground">{t("title")}</h1>

        {showUpsell && (
          <a href={siteConfig.storeUrl} target="_blank" rel="noreferrer" className="mb-7 flex flex-col gap-4 rounded-2xl border border-brand/20 bg-brand/5 p-4 transition hover:bg-brand/10 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand text-white"><ShoppingBag className="size-5" /></span>
              <div>
                <p className="text-sm font-black">{t("upsell.title")}</p>
                <p className="mt-1 text-xs font-bold text-muted-foreground">{t("upsell.body")}</p>
              </div>
            </div>
            <span className="inline-flex h-10 shrink-0 items-center justify-center rounded-xl bg-brand px-4 text-sm font-black text-white">{t("upsell.storeButton")}</span>
          </a>
        )}

        <OfflinePageGuard policy="online-tool" userId={user?.id ?? "anonymous"}>
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
          <CategoryCard icon={BookOpen} title={t("books.title")}>
            {books.length ? books.map((book) => (
              <a key={book.id} href={book.filePath ?? book.externalUrl ?? "#"} target="_blank" rel="noreferrer" className="group flex items-center justify-between gap-3 rounded-xl border border-border bg-background px-4 py-3 text-sm font-black transition hover:border-brand/30 hover:bg-brand/[0.03]">
                <span className="truncate">{book.title}</span>
                <ExternalLink className="size-4 shrink-0 text-muted-foreground group-hover:text-brand" />
              </a>
            )) : <Empty label={t("books.empty")} />}
          </CategoryCard>

          <CategoryCard icon={PlayCircle} title={t("explanations.title")}>
            {explanations.length ? explanations.map((explanation) => (
              <a key={explanation.id} href={explanation.externalUrl} target="_blank" rel="noreferrer" className="group flex items-center justify-between gap-3 rounded-xl border border-border bg-background px-4 py-3 text-sm font-black transition hover:border-brand/30 hover:bg-brand/[0.03]">
                <span className="truncate">{explanation.name}</span>
                <ExternalLink className="size-4 shrink-0 text-muted-foreground group-hover:text-brand" />
              </a>
            )) : <Empty label={t("explanations.empty")} />}
          </CategoryCard>

          <CategoryCard icon={ClipboardCheck} title={t("tests.trainingTitle")}>
            {trainingTests.length ? trainingTests.map((test) => (
              <Link key={test.id} href={`/free-content/tests/${test.id}/training`} className="group flex items-center justify-between gap-3 rounded-xl border border-border bg-background px-4 py-3 text-sm font-black transition hover:border-brand/30 hover:bg-brand/[0.03]">
                <span className="truncate">{test.title}</span>
                <ChevronLeft className="size-4 shrink-0 text-muted-foreground transition group-hover:-translate-x-0.5 group-hover:text-brand rtl:rotate-0 ltr:rotate-180" />
              </Link>
            )) : <Empty label={t("tests.trainingEmpty")} />}
          </CategoryCard>

          <CategoryCard icon={FileCheck2} title={t("tests.mockTitle")}>
            {mockTests.length ? mockTests.map((test) => (
              <Link key={test.id} href={`/free-content/tests/${test.id}/mock`} className="group flex items-center justify-between gap-3 rounded-xl border border-border bg-background px-4 py-3 text-sm font-black transition hover:border-brand/30 hover:bg-brand/[0.03]">
                <span className="truncate">{test.title}</span>
                <ChevronLeft className="size-4 shrink-0 text-muted-foreground transition group-hover:-translate-x-0.5 group-hover:text-brand rtl:rotate-0 ltr:rotate-180" />
              </Link>
            )) : <Empty label={t("tests.mockEmpty")} />}
          </CategoryCard>
        </div>
        </OfflinePageGuard>
      </section>
    </main>
  );
}

function Empty({ label }: { label: string }) {
  return <p className="rounded-xl border border-dashed border-border p-5 text-center text-xs font-bold text-muted-foreground">{label}</p>;
}

function CategoryCard({ icon: Icon, title, children }: { icon: typeof BookOpen; title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
      <div className="flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand/10 text-brand"><Icon className="size-5" /></span>
        <h2 className="text-xl font-black">{title}</h2>
      </div>
      <div className="mt-5 grid gap-2">{children}</div>
    </section>
  );
}
