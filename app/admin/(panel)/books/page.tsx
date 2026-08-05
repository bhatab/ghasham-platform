import { Metadata } from "next";

import { requireAdminUser } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { deleteCourseBook, uploadCourseBook } from "@/actions/admin";
import { Button } from "@/components/ui/Button";

export const metadata: Metadata = {
  title: "إدارة الكتب",
};

const SUBJECTS = ["math", "physics", "chemistry", "biology"] as const;

type SubjectType = (typeof SUBJECTS)[number];

export default async function AdminBooksPage() {
  await requireAdminUser();

  const [courses, books] = await Promise.all([
    prisma.availableCourses.findMany({
      orderBy: [{ shortCode: "asc" }],
      select: { id: true, shortCode: true },
    }),
    prisma.books.findMany({
      orderBy: [{ createdAt: "desc" }],
      select: {
        id: true,
        title: true,
        course: { select: { shortCode: true } },
        subject: true,
        filePath: true,
      },
      take: 50,
    }),
  ]);

  return (
    <div className="space-y-8">
      <div className="rounded-[2rem] border border-border/70 bg-slate-950 px-8 py-10 text-white shadow-xl shadow-slate-950/10">
        <p className="text-xs uppercase tracking-[0.3em] text-brand/70">إدارة الكتب</p>
        <h2 className="mt-3 text-3xl font-black">لوحة إدارة الكتب</h2>
        <p className="mt-3 max-w-2xl text-sm text-slate-300">
          يمكنك رفع كتب جديدة وإدارتها حسب الدورة والمادة. هذا النظام مؤقت ويعمل مع جميع الدورات المضافة.
        </p>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <section className="rounded-[2rem] border border-border/70 bg-white p-6 shadow-sm">
          <h3 className="text-lg font-black text-foreground">رفع كتاب جديد</h3>
          <form action={uploadCourseBook} className="mt-6 grid gap-4">
            <label className="grid gap-2 text-sm font-semibold text-foreground">
              الدورة
              <select name="courseId" className="rounded-2xl border border-border/70 bg-muted/50 p-3 outline-none">
                {courses.map((course) => (
                  <option value={course.id} key={course.id}>
                    {course.shortCode}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-2 text-sm font-semibold text-foreground">
              عنوان الكتاب
              <input
                name="title"
                type="text"
                required
                className="rounded-2xl border border-border/70 bg-muted/50 p-3 outline-none"
              />
            </label>
            <label className="grid gap-2 text-sm font-semibold text-foreground">
              المادة
              <select name="subject" className="rounded-2xl border border-border/70 bg-muted/50 p-3 outline-none">
                {SUBJECTS.map((subject) => (
                  <option key={subject} value={subject}>
                    {subject}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-2 text-sm font-semibold text-foreground">
              ملف PDF أو كتاب
              <input
                name="file"
                type="file"
                accept=".pdf,.doc,.docx,.txt"
                required
                className="rounded-2xl border border-border/70 bg-muted/50 p-3 outline-none"
              />
            </label>
            <Button type="submit" color="brand" className="w-full">
              رفع الكتاب
            </Button>
          </form>
        </section>

        <section className="rounded-[2rem] border border-border/70 bg-white p-6 shadow-sm">
          <h3 className="text-lg font-black text-foreground">الكتب الحالية</h3>
          <div className="mt-5 space-y-3">
            {books.map((book) => (
              <div key={book.id} className="rounded-3xl border border-border/70 bg-muted/70 p-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-semibold text-foreground">{book.title}</p>
                    <p className="text-xs text-muted-foreground">{book.course.shortCode} • {book.subject}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={book.filePath}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-2xl border border-border/70 bg-white px-4 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-muted"
                    >
                      معاينة
                    </a>
                    <form action={deleteCourseBook} className="inline-flex">
                      <input type="hidden" name="bookId" value={book.id} />
                      <Button type="submit" variant="outline" color="destructive" size="sm">
                        حذف
                      </Button>
                    </form>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
