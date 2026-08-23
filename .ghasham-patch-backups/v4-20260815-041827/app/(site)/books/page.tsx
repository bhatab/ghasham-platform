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

export async function generateMetadata(): Promise<Metadata> {
  return getPageMetadata({ page: "books", path: "/books" });
}

type SubjectConfig = {
  key: BookSubject;
  color: string;
  icon: LucideIcon;
};

const SUBJECTS: SubjectConfig[] = [
  { key: "math", color: "bg-math", icon: Calculator },
  { key: "physics", color: "bg-physics", icon: Atom },
  { key: "chemistry", color: "bg-chemistry", icon: Beaker },
  { key: "biology", color: "bg-biology", icon: FlaskConical },
];

export default async function BooksPage() {
  const t = await getTranslations("Books");
  const user = await getCurrentUser();

  if (!user) {
    return (
      <main className="flex min-h-[calc(100vh-80px)] flex-1 flex-col bg-background">
        <section className="container mx-auto w-full max-w-7xl px-5 py-10 lg:px-8 lg:py-12">
          <h1 className="mb-6 text-3xl font-black text-foreground">{t("title")}</h1>
          <div className="max-w-3xl">
            <LockedOverlay />
          </div>
        </section>
      </main>
    );
  }

  const { selectedCourse } = await getSelectedCourse(user);

  if (!selectedCourse) {
    return (
      <main className="flex min-h-[calc(100vh-80px)] items-center justify-center bg-background px-5 py-12">
        <section className="w-full max-w-xl rounded-3xl border border-border/70 bg-card p-8 text-center shadow-sm">
          <h1 className="text-2xl font-black text-foreground">{t("noActiveCourse")}</h1>
          <p className="mt-3 text-sm leading-7 text-muted-foreground">{t("chooseOrBuyCourse")}</p>
          <Link href="/my-content" className="mt-6 inline-flex rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-brand-hover">
            {t("manageContent")}
          </Link>
        </section>
      </main>
    );
  }

  const books = await prisma.books.findMany({
    where: { courseId: selectedCourse.id, isVisible: true },
    orderBy: [{ subject: "asc" }, { isSecondary: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      title: true,
      filePath: true,
      subject: true,
      isSecondary: true,
      status: true,
    },
  });

  const booksBySubject = new Map<BookSubject, typeof books>();
  for (const subject of SUBJECTS) booksBySubject.set(subject.key, []);
  for (const book of books) booksBySubject.get(book.subject)?.push(book);

  return (
    <main className="flex min-h-[calc(100vh-80px)] flex-1 flex-col bg-background">
      <section className="container mx-auto flex min-h-[calc(100vh-80px)] max-w-7xl flex-1 flex-col px-5 py-12 lg:px-8">
        <h1 className="mb-6 text-3xl font-black text-foreground">{t("title")}</h1>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {SUBJECTS.map((subject) => {
            const Icon = subject.icon;
            const subjectBooks = booksBySubject.get(subject.key) ?? [];

            return (
              <article key={subject.key} className="group overflow-hidden rounded-2xl border border-border/70 bg-card transition-all hover:-translate-y-1 hover:shadow-xl hover:shadow-black/5 dark:hover:shadow-black/20">
                <div className={`flex h-28 items-center justify-between ${subject.color} p-5 text-white`}>
                  <Icon className="h-10 w-10 transition-transform duration-300 group-hover:rotate-12 group-hover:scale-110" aria-hidden="true" />
                  <h2 className="text-3xl font-black opacity-30">{t(subject.key)}</h2>
                </div>
                <div className="min-h-32 p-5">
                  {subjectBooks.length ? (
                    <div className="flex flex-col gap-3">
                      {subjectBooks.map((book) =>
                        book.status === "available" ? (
                          <DownloadBookButton key={book.id} href={getProtectedBookUrl(book)} title={book.title} color={subject.key} secondary={book.isSecondary} />
                        ) : (
                          <div key={book.id} className="flex min-h-9 items-center justify-between gap-2 rounded-lg border border-border bg-muted px-3 text-sm font-bold text-muted-foreground">
                            <span>{book.title}</span><span className="text-xs">{t("comingSoon")}</span>
                          </div>
                        ),
                      )}
                    </div>
                  ) : (
                    <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">{t("noSubjectBooks")}</p>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </main>
  );
}
