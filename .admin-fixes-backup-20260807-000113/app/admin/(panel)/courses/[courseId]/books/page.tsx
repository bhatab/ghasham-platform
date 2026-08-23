import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink, FileText, PencilLine, Plus, Trash2 } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { deleteCourseBook, updateCourseBook, uploadCourseBook } from "@/actions/admin/books/write";
import { AdminModal } from "@/components/admin/AdminModal";
import { PageHeader } from "@/components/admin/PageHeader";
import { PermissionGuard } from "@/components/admin/PermissionGuard";
import { Button } from "@/components/ui/Button";
import { requireAdminUser } from "@/lib/admin";
import { getProtectedBookUrl } from "@/lib/book-files";
import { getCourseDisplayName } from "@/lib/course-code";
import prisma from "@/lib/prisma";

export const metadata: Metadata = { title: "إدارة الكتب" };
const SUBJECTS = ["math", "physics", "chemistry", "biology"] as const;
const inputClass = "h-11 rounded-xl border border-border bg-background px-3 text-sm outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/15";

export default async function CourseBooksPage({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  await requireAdminUser({ permission: "COURSES_VIEW" });
  await requireAdminUser({ anyOf: ["BOOKS_VIEW", "BOOKS_CREATE", "BOOKS_EDIT", "BOOKS_DELETE", "FILES_VIEW", "FILES_UPLOAD", "FILES_DELETE"] });
  const t = await getTranslations("Admin");
  const courseT = await getTranslations("MyContent");
  const course = await prisma.availableCourses.findUnique({ where: { id: courseId }, select: { id: true, shortCode: true } });
  if (!course) notFound();
  const books = await prisma.books.findMany({ where: { courseId }, orderBy: [{ subject: "asc" }, { isSecondary: "asc" }, { createdAt: "desc" }], select: { id: true, title: true, subject: true, filePath: true, isSecondary: true, status: true, isVisible: true } });
  const courseDisplayName = getCourseDisplayName(course.shortCode, (key) => courseT(key));

  return (
    <div className="space-y-7">
      <PageHeader title={t("courseBooksTitle")} description={t("courseBooksDescription", { course: courseDisplayName })} actions={
        <PermissionGuard anyOf={["BOOKS_CREATE", "FILES_UPLOAD"]}>
          <BookModal title={t("uploadBookTitle")} description={t("addBookDescription")} action={uploadCourseBook} trigger={<Button color="brand"><Plus className="size-4" />{t("uploadFile")}</Button>} t={t} courseId={course.id} />
        </PermissionGuard>
      } />

      {SUBJECTS.map((subject) => {
        const subjectBooks = books.filter((book) => book.subject === subject);
        return (
          <section key={subject} className="admin-data-table">
            <div className="flex items-center justify-between border-b border-border bg-muted/40 px-5 py-4"><h2 className="font-black text-foreground">{t(subject)}</h2><span className="rounded-full bg-background px-2.5 py-1 text-xs font-bold text-muted-foreground">{subjectBooks.length}</span></div>
            <div className="admin-data-table-header hidden grid-cols-[1.5fr_0.8fr_0.8fr_0.8fr_0.7fr_auto] gap-3 px-5 py-3 lg:grid"><span>{t("fileTitle")}</span><span>{t("bookType")}</span><span>{t("availability")}</span><span>{t("visibility")}</span><span>{t("fileLabel")}</span><span className="text-end">{t("actionsColumn")}</span></div>
            <div className="admin-data-table-body divide-y divide-border">
              {subjectBooks.map((book) => (
                <article key={book.id} className="grid gap-3 px-5 py-4 lg:grid-cols-[1.5fr_0.8fr_0.8fr_0.8fr_0.7fr_auto] lg:items-center">
                  <p className="min-w-0 truncate font-bold text-foreground">{book.title}</p>
                  <p className="text-sm text-muted-foreground">{book.isSecondary ? t("secondaryBook") : t("primaryBook")}</p>
                  <div><StatusBadge active={book.status === "available"} activeLabel={t("available")} inactiveLabel={t("comingSoon")} /></div>
                  <div><StatusBadge active={book.isVisible} activeLabel={t("visible")} inactiveLabel={t("hidden")} /></div>
                  <PermissionGuard anyOf={["BOOKS_VIEW", "FILES_VIEW"]}><Link href={getProtectedBookUrl(book)} target="_blank" className="inline-flex items-center gap-1 text-sm font-bold text-brand hover:underline"><ExternalLink className="size-4" />{t("preview")}</Link></PermissionGuard>
                  <div className="flex flex-wrap justify-end gap-2">
                    <PermissionGuard permission="BOOKS_EDIT"><BookModal title={t("editBook")} description={book.title} action={updateCourseBook} trigger={<Button variant="outline" size="sm"><PencilLine className="size-4" />{t("editLabel")}</Button>} t={t} courseId={course.id} book={book} /></PermissionGuard>
                    <PermissionGuard anyOf={["BOOKS_DELETE", "FILES_DELETE"]}><AdminModal title={t("deleteBook")} description={t("deleteBookWarning", { title: book.title })} size="md" trigger={<Button variant="outline" color="destructive" size="sm"><Trash2 className="size-4" />{t("delete")}</Button>}><form action={deleteCourseBook}><input type="hidden" name="bookId" value={book.id} /><Button type="submit" color="destructive" className="w-full">{t("confirmDelete")}</Button></form></AdminModal></PermissionGuard>
                  </div>
                </article>
              ))}
              {subjectBooks.length === 0 && <div className="p-9 text-center"><FileText className="mx-auto size-7 text-muted-foreground" /><p className="mt-2 text-sm text-muted-foreground">{t("noBooksForSubject")}</p></div>}
            </div>
          </section>
        );
      })}
    </div>
  );
}

type Translator = Awaited<ReturnType<typeof getTranslations>>;
type BookData = { id: string; title: string; subject: string; isSecondary: boolean; status: "available" | "coming_soon"; isVisible: boolean };

function StatusBadge({ active, activeLabel, inactiveLabel }: { active: boolean; activeLabel: string; inactiveLabel: string }) {
  return <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${active ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"}`}>{active ? activeLabel : inactiveLabel}</span>;
}

function BookModal({ title, description, action, trigger, t, courseId, book }: { title: string; description: string; action: (data: FormData) => Promise<void>; trigger: React.ReactNode; t: Translator; courseId: string; book?: BookData }) {
  return (
    <AdminModal title={title} description={description} trigger={trigger}>
      <form action={action} className="grid gap-4 sm:grid-cols-2">
        <input type="hidden" name="courseId" value={courseId} />{book && <input type="hidden" name="bookId" value={book.id} />}
        <label className="grid gap-1.5 text-sm font-bold sm:col-span-2"><span>{t("fileTitle")}</span><input name="title" required maxLength={160} defaultValue={book?.title} className={inputClass} /></label>
        <label className="grid gap-1.5 text-sm font-bold"><span>{t("subjectLabel")}</span><select name="subject" defaultValue={book?.subject ?? "math"} className={inputClass}>{SUBJECTS.map((subject) => <option key={subject} value={subject}>{t(subject)}</option>)}</select></label>
        <label className="grid gap-1.5 text-sm font-bold"><span>{t("bookType")}</span><select name="bookType" defaultValue={book?.isSecondary ? "secondary" : "primary"} className={inputClass}><option value="primary">{t("primaryBook")}</option><option value="secondary">{t("secondaryBook")}</option></select></label>
        <label className="grid gap-1.5 text-sm font-bold"><span>{t("availability")}</span><select name="status" defaultValue={book?.status ?? "available"} className={inputClass}><option value="available">{t("available")}</option><option value="coming_soon">{t("comingSoon")}</option></select></label>
        <label className="grid gap-1.5 text-sm font-bold"><span>{t("visibility")}</span><select name="visibility" defaultValue={book?.isVisible === false ? "hidden" : "visible"} className={inputClass}><option value="visible">{t("visible")}</option><option value="hidden">{t("hidden")}</option></select></label>
        <label className="grid gap-1.5 text-sm font-bold sm:col-span-2"><span>{book ? t("replaceFileOptional") : t("fileLabel")}</span><input name="file" type="file" required={!book} accept=".pdf,.doc,.docx,.txt,.ppt,.pptx" className="rounded-xl border border-dashed border-border bg-muted/30 p-3 text-sm file:me-3 file:rounded-lg file:border-0 file:bg-brand file:px-3 file:py-2 file:font-bold file:text-white" /></label>
        <Button type="submit" color="brand" className="sm:col-span-2">{book ? t("saveChanges") : t("uploadFile")}</Button>
      </form>
    </AdminModal>
  );
}
