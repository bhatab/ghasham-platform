import type { Metadata } from "next";
import { redirect } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import { Atom, Beaker, BookOpen, Calculator, FlaskConical } from "lucide-react";
import { getTranslations } from "next-intl/server";

import type { BookSubject } from "@/app/generated/prisma/enums";
import { DownloadBookButton } from "@/components/books/DownloadBookButton";
import { OfflinePageGuard } from "@/components/offline/OfflinePageGuard";
import { getCurrentUser } from "@/lib/auth";
import { getProtectedBookUrl } from "@/lib/book-files";
import { getSelectedCourse } from "@/lib/courses";
import prisma from "@/lib/prisma";
import { getPageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> { return getPageMetadata({ page: "books", path: "/books", index: false }); }

type SubjectConfig = { key: BookSubject; color: string; soft: string; icon: LucideIcon };
const SUBJECTS: SubjectConfig[] = [
  { key: "math", color: "bg-math", soft: "bg-math/10 text-math", icon: Calculator },
  { key: "physics", color: "bg-physics", soft: "bg-physics/10 text-physics", icon: Atom },
  { key: "chemistry", color: "bg-chemistry", soft: "bg-chemistry/10 text-chemistry", icon: Beaker },
  { key: "biology", color: "bg-biology", soft: "bg-biology/10 text-biology", icon: FlaskConical },
];

export default async function BooksPage() {
  const t = await getTranslations("Books");
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const { selectedCourse } = await getSelectedCourse(user);
  if (!selectedCourse) redirect("/my-content");

  const curricula = await prisma.curriculum.findMany({
    where: { courseId: selectedCourse.id, isVisible: true, hasBooks: true, bookVisible: true },
    orderBy: [{ subject: "asc" }, { bookSortOrder: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      name: true,
      subject: true,
      book: { select: { id: true, filePath: true } },
    },
  });

  return (
    <main className="flex min-h-[calc(100vh-80px)] flex-1 flex-col bg-background">
      <section className="container mx-auto flex max-w-7xl flex-1 flex-col px-5 py-10 lg:px-8">
        <h1 className="mb-6 text-3xl font-black leading-tight">{t("title")}</h1>
        <OfflinePageGuard policy="books" userId={user.id}>
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
          {SUBJECTS.map((subject) => {
            const Icon = subject.icon;
            const rows = curricula.filter((item) => item.subject === subject.key);
            return (
              <section key={subject.key} className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
                <div className={`flex items-center gap-3 ${subject.color} p-5 text-white`}><Icon className="size-8" /><h2 className="text-xl font-black">{t(subject.key)}</h2></div>
                <div className="space-y-2.5 p-4">
                  {rows.map((curriculum) => {
                    const book = curriculum.book ?? null;
                    const href = book ? getProtectedBookUrl(book) : null;
                    return href
                      ? <DownloadBookButton key={curriculum.id} href={href} title={curriculum.name} color={subject.key} offlineBookId={book?.id} />
                      : <ComingSoonBook key={curriculum.id} title={curriculum.name} label={t("comingSoon")} soft={subject.soft} />;
                  })}
                  {rows.length === 0 && <p className="rounded-xl border border-dashed border-border p-5 text-center text-sm text-muted-foreground">{t("noSubjectBooks")}</p>}
                </div>
              </section>
            );
          })}
        </div>
        </OfflinePageGuard>
      </section>
    </main>
  );
}

function ComingSoonBook({ title, label, soft }: { title: string; label: string; soft: string }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background p-3.5 text-muted-foreground">
      <span className="flex min-w-0 items-center gap-3">
        <span className={`grid size-9 shrink-0 place-items-center rounded-lg ${soft}`}><BookOpen className="size-4" /></span>
        <span className="truncate text-sm font-black">{title}</span>
      </span>
      <span className="shrink-0 rounded-md bg-amber-500/10 px-2 py-1 text-[10px] font-black text-amber-700 dark:text-amber-300">{label}</span>
    </div>
  );
}
