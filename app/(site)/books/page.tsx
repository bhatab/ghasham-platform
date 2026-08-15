import type { Metadata } from "next";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { Atom, Beaker, Calculator, FlaskConical } from "lucide-react";
import { getTranslations } from "next-intl/server";

import type { BookSubject } from "@/app/generated/prisma/enums";
import { DownloadBookButton } from "@/components/books/DownloadBookButton";
import { LockedOverlay } from "@/components/LockedOverlay";
import { getCurrentUser } from "@/lib/auth";
import { getProtectedBookUrl } from "@/lib/book-files";
import { getSelectedCourse } from "@/lib/courses";
import prisma from "@/lib/prisma";
import { getPageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> { return getPageMetadata({ page: "books", path: "/books" }); }
type SubjectConfig = { key: BookSubject; color: string; icon: LucideIcon };
const SUBJECTS: SubjectConfig[] = [
  { key: "math", color: "bg-math", icon: Calculator }, { key: "physics", color: "bg-physics", icon: Atom }, { key: "chemistry", color: "bg-chemistry", icon: Beaker }, { key: "biology", color: "bg-biology", icon: FlaskConical },
];

export default async function BooksPage() {
  const t = await getTranslations("Books");
  const user = await getCurrentUser();
  if (!user) return <main className="flex min-h-[calc(100vh-80px)] flex-1 flex-col bg-background"><section className="container mx-auto w-full max-w-7xl px-5 py-8 lg:px-8 lg:py-10"><h1 className="mb-4 text-3xl font-black text-foreground">{t("title")}</h1><div className="max-w-3xl"><LockedOverlay /></div></section></main>;

  const { selectedCourse } = await getSelectedCourse(user);
  if (!selectedCourse) return <main className="flex min-h-[calc(100vh-80px)] items-center justify-center bg-background px-5 py-12"><section className="w-full max-w-xl rounded-3xl border border-border/70 bg-card p-8 text-center shadow-sm"><h1 className="text-2xl font-black">{t("noActiveCourse")}</h1><p className="mt-3 text-sm leading-7 text-muted-foreground">{t("chooseOrBuyCourse")}</p><Link href="/my-content" className="mt-6 inline-flex rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-hover">{t("manageContent")}</Link></section></main>;

  const books = await prisma.books.findMany({
    where: { courseId: selectedCourse.id, isVisible: true },
    orderBy: [{ subject: "asc" }, { sortOrder: "asc" }, { createdAt: "asc" }],
    select: { id: true, title: true, filePath: true, subject: true, isSecondary: true, status: true, sortOrder: true, curriculum: { select: { id: true, name: true, isVisible: true, hasBooks: true, sortOrder: true } } },
  });

  return <main className="flex min-h-[calc(100vh-80px)] flex-1 flex-col bg-background"><section className="container mx-auto flex max-w-7xl flex-1 flex-col px-5 py-10 lg:px-8"><h1 className="mb-6 text-3xl font-black">{t("title")}</h1><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
    {SUBJECTS.map((subject) => {
      const Icon = subject.icon;
      const subjectBooks = books
        .filter((book) => book.subject === subject.key && (!book.curriculum || (book.curriculum.isVisible && book.curriculum.hasBooks)))
        .sort((a, b) => (a.curriculum?.sortOrder ?? 1_000_000) - (b.curriculum?.sortOrder ?? 1_000_000) || a.sortOrder - b.sortOrder);
      const groups = new Map<string, { name: string; books: typeof subjectBooks }>();
      for (const book of subjectBooks) { const key = book.curriculum?.id ?? "legacy"; const group = groups.get(key) ?? { name: book.curriculum?.name ?? t("additionalBooks"), books: [] }; group.books.push(book); groups.set(key, group); }
      return <article key={subject.key} className="group overflow-hidden rounded-2xl border border-border/70 bg-card transition-all hover:-translate-y-1 hover:shadow-xl hover:shadow-black/5"><div className={`flex h-28 items-center justify-between ${subject.color} p-5 text-white`}><Icon className="h-10 w-10 transition-transform duration-300 group-hover:rotate-12 group-hover:scale-110" /><h2 className="text-3xl font-black opacity-30">{t(subject.key)}</h2></div><div className="min-h-32 space-y-5 p-5">
        {[...groups.values()].map((group) => <section key={group.name} className="space-y-2.5"><h3 className="text-xs font-black text-muted-foreground">{group.name}</h3><div className="flex flex-col gap-2.5">{group.books.map((book) => book.status === "available" ? <DownloadBookButton key={book.id} href={getProtectedBookUrl(book)} title={book.title} color={subject.key} secondary={book.isSecondary} /> : <ComingSoonBook key={book.id} title={book.title} prefix={t("downloadPrefix")} label={t("comingSoon")} />)}</div></section>)}
        {subjectBooks.length === 0 && <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">{t("noSubjectBooks")}</p>}
      </div></article>;
    })}
  </div></section></main>;
}

function ComingSoonBook({ title, prefix, label }: { title: string; prefix: string; label: string }) {
  return <div className="relative flex min-h-10 items-center justify-center overflow-visible rounded-xl border border-border bg-muted/55 px-4 py-2.5 text-center text-sm font-black text-muted-foreground"><span className="inline-flex min-w-0 items-center justify-center gap-2"><span className="shrink-0">{prefix}</span><span className="truncate">{title}</span></span><span className="absolute -start-2 -top-2 -rotate-6 rounded-md bg-amber-500 px-2 py-1 text-[10px] font-black text-white shadow-md ring-2 ring-background">{label}</span></div>;
}
