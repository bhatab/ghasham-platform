import { redirect } from "next/navigation";
import { BookOpen, Download, Presentation, Video, type LucideIcon } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";

import { DownloadBookButton } from "@/components/books/DownloadBookButton";
import { PageHeader } from "@/components/admin/PageHeader";
import { getCurrentUser } from "@/lib/auth";
import { getProtectedBookUrl } from "@/lib/book-files";
import { getCourseDisplayName } from "@/lib/course-code";
import { getPrivatePageMetadata } from "@/lib/seo";
import prisma from "@/lib/prisma";

const subjectLabels = {
  math: { ar: "الرياضيات", en: "Mathematics" },
  physics: { ar: "الفيزياء", en: "Physics" },
  chemistry: { ar: "الكيمياء", en: "Chemistry" },
  biology: { ar: "الأحياء", en: "Biology" },
} as const;

export async function generateMetadata() {
  return getPrivatePageMetadata("لوحة المعلمين");
}

export default async function TeacherPortalPage() {
  const [user, locale, courseT] = await Promise.all([getCurrentUser(), getLocale(), getTranslations("MyContent")]);
  if (!user) redirect("/login");
  const assignments = await prisma.instructor.findMany({
    where: { phone: user.phone, isActive: true, subject: { not: null }, course: { isActive: true } },
    orderBy: [{ course: { shortCode: "desc" } }, { subject: "asc" }],
    select: {
      id: true, name: true, subject: true,
      course: {
        select: {
          shortCode: true,
          books: {
            where: { filePath: { not: null } },
            orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
            select: { id: true, title: true, filePath: true, subject: true },
          },
          curricula: {
            select: {
              name: true,
              subject: true,
              sections: {
                orderBy: { sortOrder: "asc" },
                select: {
                  title: true,
                  lessons: {
                    orderBy: { sortOrder: "asc" },
                    select: {
                      id: true,
                      title: true,
                      presentations: { orderBy: { createdAt: "desc" }, select: { id: true, title: true } },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  });
  const english = locale !== "ar";
  return <main className="mx-auto min-h-[70vh] w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6">
    <PageHeader title={english ? "Teacher portal" : "لوحة المعلمين"} description={english ? "Your assigned subject materials across courses." : "المواد والكتب المسندة إليك في الدورات."} />
    {assignments.length ? <div className="grid gap-4 md:grid-cols-2">{assignments.map((assignment) => {
      const subject = assignment.subject ?? "math";
      const books = assignment.course.books.filter((book) => book.subject === subject);
      return <section key={assignment.id} className="overflow-hidden rounded-2xl border border-border bg-card">
        <header className="border-b border-border bg-muted/20 p-5"><p className="text-xs font-bold text-muted-foreground">{getCourseDisplayName(assignment.course.shortCode, (key) => courseT(key))}</p><h2 className="mt-1 text-xl font-black">{english ? subjectLabels[subject].en : subjectLabels[subject].ar}</h2><p className="mt-1 text-sm text-muted-foreground">{english ? "Assigned teacher" : "المعلم"}: {assignment.name}</p></header>
        <div className="grid gap-2 p-4">{books.map((book) => {
          const href = getProtectedBookUrl(book);
          return href ? <DownloadBookButton key={book.id} href={href} title={book.title} color={subject} offlineBookId={null} /> : null;
        })}{!books.length && <p className="rounded-xl border border-dashed border-border p-5 text-center text-sm text-muted-foreground">{english ? "No files are assigned yet." : "لا توجد كتب مرفوعة لهذه المادة حالياً."}</p>}</div>
        <div className="border-t border-border p-4"><h3 className="mb-3 flex items-center gap-2 font-black"><Presentation className="size-4 text-brand"/>{english ? "Lesson presentations" : "عروض الدروس PDF"}</h3><div className="space-y-3">{assignment.course.curricula.filter((curriculum) => curriculum.subject === subject).flatMap((curriculum) => curriculum.sections.flatMap((section) => section.lessons.flatMap((lesson) => lesson.presentations.map((presentation) => ({ ...presentation, lessonTitle: lesson.title, curriculumName: curriculum.name, sectionTitle: section.title }))))).map((presentation) => <a key={presentation.id} href={`/api/teacher/presentations/${presentation.id}`} className="flex items-center justify-between gap-3 rounded-xl border border-border p-3 text-sm transition hover:border-brand/40 hover:bg-brand/5"><span className="min-w-0"><span className="block truncate font-black">{presentation.title}</span><span className="mt-1 block truncate text-xs text-muted-foreground">{presentation.curriculumName} · {presentation.sectionTitle} · {presentation.lessonTitle}</span></span><Download className="size-4 shrink-0 text-brand"/></a>)}{!assignment.course.curricula.some((curriculum) => curriculum.subject === subject && curriculum.sections.some((section) => section.lessons.some((lesson) => lesson.presentations.length))) && <p className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted-foreground">{english ? "No lesson presentations are assigned yet." : "لا توجد عروض مضافة للدروس حتى الآن."}</p>}</div><div className="mt-4 grid sm:grid-cols-2"><TeacherResourceCard icon={Video} label={english ? "Curriculum videos" : "فيديوهات المنهج"} detail={english ? "Teacher video upload is not enabled yet; lesson upload workflow remains under repair." : "رفع فيديوهات المعلمين غير مفعّل حتى الآن؛ نكمل إصلاح مسار رفع الفيديو."}/></div></div>
      </section>;
    })}</div> : <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center"><BookOpen className="mx-auto size-8 text-brand"/><h2 className="mt-3 font-black">{english ? "No teacher access is linked to this account" : "لا توجد صلاحية معلم مرتبطة بهذا الحساب"}</h2><p className="mt-2 text-sm text-muted-foreground">{english ? "Ask an administrator to connect this account's phone number to your teacher assignment." : "اطلب من إدارة المنصة ربط رقم هذا الحساب بإسنادك التعليمي."}</p></div>}
  </main>;
}

function TeacherResourceCard({ icon: Icon, label, detail }: { icon: LucideIcon; label: string; detail: string }) {
  return <article className="rounded-xl border border-border bg-background p-3"><div className="flex items-center gap-2 font-black"><Icon className="size-4 text-brand"/>{label}</div><p className="mt-1 text-xs leading-5 text-muted-foreground">{detail}</p></article>;
}
