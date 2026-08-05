import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { Atom, Beaker, Calculator, FlaskConical } from "lucide-react";
import { getTranslations } from "next-intl/server";

import type { BookSubject } from "@/app/generated/prisma/enums";
import { Button } from "@/components/ui/Button";
import { LockedOverlay } from "@/components/LockedOverlay";
import { getCurrentUser } from "@/lib/auth";
import { getSelectedCourse } from "@/lib/courses";
import prisma from "@/lib/prisma";

type SubjectConfig = {
  key: BookSubject;
  color: string;
  icon: LucideIcon;
  light: string;
  text: string;
};

const SUBJECTS: SubjectConfig[] = [
  {
    key: "math",
    color: "bg-math",
    icon: Calculator,
    light: "bg-math-light",
    text: "text-math-strong",
  },
  {
    key: "physics",
    color: "bg-physics",
    icon: Atom,
    light: "bg-physics-light",
    text: "text-physics-strong",
  },
  {
    key: "chemistry",
    color: "bg-chemistry",
    icon: Beaker,
    light: "bg-chemistry-light",
    text: "text-chemistry-strong",
  },
  {
    key: "biology",
    color: "bg-biology",
    icon: FlaskConical,
    light: "bg-biology-light",
    text: "text-biology-strong",
  },
];

export default async function BooksPage() {
  const t = await getTranslations("Books");
  const user = await getCurrentUser();

  // 1. إذا كان غير مسجل، اعرض كارت الحجب فوراً دون جلب أي بيانات من قاعدة البيانات
  if (!user) {
    return (
      <main className="flex min-h-[calc(100vh-80px)] flex-1 flex-col bg-background">
        <section className="flex min-h-[calc(100vh-80px)] flex-1 flex-col justify-between container mx-auto max-w-7xl px-5 py-12 lg:px-8">
          <div className="mb-8">
            <h1 className="text-3xl font-black text-foreground">
              {t("title")}
            </h1>
          </div>
          <LockedOverlay />
        </section>
      </main>
    );
  }

  // 2. للمستخدمين المسجلين: جلب المحتوى والكتب الخاصة به
  const { selectedCourse } = await getSelectedCourse(user);

  if (!selectedCourse) {
    throw new Response("Forbidden", { status: 403 });
  }

  const books = await prisma.books.findMany({
    where: {
      courseId: selectedCourse.id,
    },
    orderBy: [{ subject: "asc" }, { isSecondary: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      title: true,
      filePath: true,
      subject: true,
      isSecondary: true,
    },
  });

  const booksBySubject = new Map<BookSubject, typeof books>();
  for (const subject of SUBJECTS) {
    booksBySubject.set(
      subject.key,
      books.filter((book) => book.subject === subject.key),
    );
  }

  return (
    <main className="flex min-h-[calc(100vh-80px)] flex-1 flex-col bg-background">
      <section className="flex min-h-[calc(100vh-80px)] flex-1 flex-col container mx-auto max-w-7xl px-5 py-12 lg:px-8">
        <div className="mb-6">
          <h1 className="text-3xl font-black text-foreground">{t("title")}</h1>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {SUBJECTS.map((subject) => {
            const Icon = subject.icon;
            const subjectBooks = booksBySubject.get(subject.key) ?? [];

            return (
              <div
                key={subject.key}
                className="group overflow-hidden rounded-2xl border border-border/70 bg-card transition-all hover:-translate-y-1 hover:shadow-xl hover:shadow-black/5 dark:hover:shadow-black/20"
              >
                <div
                  className={`flex h-28 items-center justify-between ${subject.color} p-5 text-white`}
                >
                  <Icon className="h-10 w-10 transition-transform duration-300 group-hover:rotate-12 group-hover:scale-110" />
                  <span className="text-3xl font-black opacity-30">
                    {t(subject.key)}
                  </span>
                </div>
                <div className="min-h-32 p-5">
                  {subjectBooks.length ? (
                    <div className="flex flex-col gap-3">
                      {subjectBooks.map((book) => (
                        <Button
                          key={book.id}
                          asChild
                          color={subject.key}
                          variant={book.isSecondary ? "secondary" : "solid"}
                          className="w-full"
                        >
                          <Link href={book.filePath}>{book.title}</Link>
                        </Button>
                      ))}
                    </div>
                  ) : (
                    <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
                      {t("noSubjectBooks")}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </main>
  );
}
