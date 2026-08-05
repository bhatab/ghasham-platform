import { Metadata } from "next";

import { requireAdminUser } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { Button } from "@/components/ui/Button";
import Link from "next/link";

export const metadata: Metadata = {
  title: "إدارة الكتب حسب الدورة",
};

export default async function AdminCourseBooksPage({
  params,
}: {
  params: { courseId: string };
}) {
  await requireAdminUser();

  const course = await prisma.availableCourses.findUnique({
    where: { id: params.courseId },
    select: { id: true, shortCode: true, isActive: true },
  });

  if (!course) {
    return <p>الدورة غير موجودة.</p>;
  }

  const books = await prisma.books.findMany({
    where: { courseId: course.id },
    orderBy: [{ subject: "asc" }, { createdAt: "desc" }],
    select: {
      id: true,
      title: true,
      subject: true,
      filePath: true,
      createdAt: true,
    },
  });

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between gap-4 rounded-[2rem] border border-border/70 bg-slate-950 px-8 py-6 text-white shadow-xl shadow-slate-950/10">
        <div>
          <p className="text-xs uppercase tracking-[0.3em] text-brand/70">إدارة الكتب</p>
          <h2 className="mt-3 text-3xl font-black">الدورة {course.shortCode}</h2>
          <p className="mt-2 text-sm text-slate-300">
            هنا يمكنك مراجعة الكتب المرفوعة لهذه الدورة وتعديلها أو الوصول إليها.
          </p>
        </div>
        <Link href="/admin/books" className="rounded-3xl bg-white px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-slate-100">
          رجوع إلى إدارة الكتب
        </Link>
      </div>

      <div className="rounded-[2rem] border border-border/70 bg-white p-6 shadow-sm">
        <div className="grid grid-cols-1 gap-3">
          {books.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-border/60 bg-muted/70 p-6 text-center text-muted-foreground">
              لا توجد كتب لهذه الدورة حتى الآن.
            </div>
          ) : (
            books.map((book) => (
              <div key={book.id} className="flex flex-col gap-3 rounded-3xl border border-border/70 bg-muted/70 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-semibold text-foreground">{book.title}</p>
                  <p className="text-xs text-muted-foreground">{book.subject}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={book.filePath}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-2xl border border-border/70 bg-white px-4 py-2 text-xs font-semibold text-foreground transition hover:bg-muted"
                  >
                    معاينة
                  </a>
                  <Button type="button" variant="outline" color="destructive" size="sm">
                    حذف
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
