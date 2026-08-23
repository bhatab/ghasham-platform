import { getAdminMetadata } from "@/lib/seo";
import type { ReactNode } from "react";
import Link from "next/link";
import { FileText, Plus } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import type { BookStatus, BookSubject } from "@/app/generated/prisma/enums";
import type { Prisma } from "@/app/generated/prisma/client";
import { deleteCourseBook, updateCourseBook, uploadCourseBook } from "@/actions/admin/books/write";
import { AdminActionsMenu } from "@/components/admin/AdminActionsMenu";
import { AdminListFilters } from "@/components/admin/AdminListFilters";
import { AdminModal } from "@/components/admin/AdminModal";
import { PageHeader } from "@/components/admin/PageHeader";
import { BookFilePicker } from "@/components/admin/BookFilePicker";
import { PermissionGuard } from "@/components/admin/PermissionGuard";
import { Button } from "@/components/ui/Button";
import { requireAdminCourseAccess } from "@/lib/admin";
import { getProtectedBookUrl } from "@/lib/book-files";
import prisma from "@/lib/prisma";

const SUBJECTS = ["math", "physics", "chemistry", "biology"] as const;
const STATUSES = ["available", "coming_soon"] as const;

type SubjectFilter = (typeof SUBJECTS)[number];
type StatusFilter = (typeof STATUSES)[number];

export async function generateMetadata() {
  return getAdminMetadata("courseBooksTitle");
}

export default async function CourseBooksPage({
  params,
  searchParams,
}: {
  params: Promise<{ courseId: string }>;
  searchParams: Promise<{ q?: string; subject?: string; status?: string; visibility?: string; page?: string }>;
}) {
  const { courseId } = await params;
  const { permissions } = await requireAdminCourseAccess(courseId, {
    anyOf: ["BOOKS_VIEW", "BOOKS_CREATE", "BOOKS_EDIT", "BOOKS_DELETE", "FILES_VIEW", "FILES_UPLOAD", "FILES_DELETE"],
  });
  const [{ q = "", subject = "all", status = "all", visibility = "all", page: pageParam = "1" }, t, course] = await Promise.all([
    searchParams,
    getTranslations("Admin"),
    prisma.availableCourses.findUnique({ where: { id: courseId }, select: { id: true } }),
  ]);
  if (!course) notFound();

  const page = Math.max(1, Number.parseInt(pageParam, 10) || 1);
  const pageSize = 20;
  const normalizedQuery = q.trim().slice(0, 100);
  const subjectFilter = SUBJECTS.includes(subject as SubjectFilter) ? subject as BookSubject : null;
  const statusFilter = STATUSES.includes(status as StatusFilter) ? status as BookStatus : null;
  const where: Prisma.BooksWhereInput = {
    courseId,
    ...(normalizedQuery ? { title: { contains: normalizedQuery } } : {}),
    ...(subjectFilter ? { subject: subjectFilter } : {}),
    ...(statusFilter ? { status: statusFilter } : {}),
    ...(visibility === "visible" ? { isVisible: true } : visibility === "hidden" ? { isVisible: false } : {}),
  };

  const [books, count] = await Promise.all([
    prisma.books.findMany({
      where,
      orderBy: [{ subject: "asc" }, { isSecondary: "asc" }, { createdAt: "desc" }],
      select: { id: true, title: true, subject: true, filePath: true, isSecondary: true, status: true, isVisible: true, _count: { select: { downloads: { where: { status: "success" } } } } },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.books.count({ where }),
  ]);
  const totalPages = Math.max(1, Math.ceil(count / pageSize));
  const queryString = new URLSearchParams({
    ...(q ? { q } : {}),
    ...(subject !== "all" ? { subject } : {}),
    ...(status !== "all" ? { status } : {}),
    ...(visibility !== "all" ? { visibility } : {}),
  });

  return (
    <div className="space-y-6">
      <PageHeader title={t("courseBooksTitle")} actions={
        <PermissionGuard anyOf={["BOOKS_CREATE", "FILES_UPLOAD"]}>
          <BookModal title={t("uploadBookTitle")} action={uploadCourseBook} trigger={<Button color="brand"><Plus className="size-4" />{t("uploadFile")}</Button>} t={t} courseId={course.id} />
        </PermissionGuard>
      } />

      <AdminListFilters
        query={q}
        placeholder={t("searchBooks")}
        filters={[
          {
            name: "subject",
            label: t("subjectLabel"),
            value: subject,
            options: [{ value: "all", label: t("all") }, ...SUBJECTS.map((value) => ({ value, label: t(value) }))],
          },
          {
            name: "status",
            label: t("availability"),
            value: status,
            options: [
              { value: "all", label: t("all") },
              { value: "available", label: t("available") },
              { value: "coming_soon", label: t("comingSoon") },
            ],
          },
          {
            name: "visibility",
            label: t("visibility"),
            value: visibility,
            options: [
              { value: "all", label: t("all") },
              { value: "visible", label: t("visible") },
              { value: "hidden", label: t("hidden") },
            ],
          },
        ]}
      />

      <section className="admin-data-table">
        <div className="flex items-center justify-between border-b border-border bg-muted/40 px-5 py-4"><h2 className="font-black text-foreground">{t("books")}</h2><span className="rounded-full bg-background px-2.5 py-1 text-xs font-bold text-muted-foreground">{count}</span></div>
        <div className="admin-data-table-header hidden grid-cols-[minmax(0,1.5fr)_minmax(0,.7fr)_minmax(0,.7fr)_minmax(0,.7fr)_minmax(0,.65fr)_minmax(0,.65fr)_minmax(0,.7fr)_4rem] gap-3 px-5 py-3 md:grid">
          <span>{t("fileTitle")}</span><span>{t("subjectLabel")}</span><span>{t("bookType")}</span><span>{t("availability")}</span><span>{t("visibility")}</span><span>{t("downloadsColumn")}</span><span>{t("fileLabel")}</span><span>{t("actionsColumn")}</span>
        </div>
        <div className="admin-data-table-body divide-y divide-border">
          {books.map((book) => (
            <article key={book.id} className="admin-data-table-row grid grid-cols-[minmax(0,1.5fr)_minmax(0,.7fr)_minmax(0,.7fr)_minmax(0,.7fr)_minmax(0,.65fr)_minmax(0,.65fr)_minmax(0,.7fr)_4rem] gap-3 px-5 py-4 md:items-center">
              <p data-label={t("fileTitle")} className="min-w-0 font-bold text-foreground">{book.title}</p>
              <p data-label={t("subjectLabel")} className="text-sm text-muted-foreground">{t(book.subject)}</p>
              <p data-label={t("bookType")} className="text-sm text-muted-foreground">{book.isSecondary ? t("secondaryBook") : t("primaryBook")}</p>
              <div data-label={t("availability")}><StatusBadge active={book.status === "available"} activeLabel={t("available")} inactiveLabel={t("comingSoon")} /></div>
              <div data-label={t("visibility")}><StatusBadge active={book.isVisible} activeLabel={t("visible")} inactiveLabel={t("hidden")} /></div>
              <div data-label={t("downloadsColumn")} className="text-sm font-bold">
                {permissions.can("USERS_VIEW") ? (
                  <Link href={`/admin/courses/${course.id}/books/${book.id}/downloads`} className="inline-flex rounded-lg bg-brand/10 px-2 py-1 text-brand transition hover:bg-brand/15">{book._count.downloads}</Link>
                ) : book._count.downloads}
              </div>
              <div data-label={t("fileLabel")}><PermissionGuard anyOf={["BOOKS_VIEW", "FILES_VIEW"]}><Link href={getProtectedBookUrl(book)} download className="inline-flex text-sm font-bold text-brand hover:underline">{t("download")}</Link></PermissionGuard></div>
              <div data-label={t("actionsColumn")} className="admin-table-cell-actions">
                <AdminActionsMenu label={t("actionsColumn")}>
                  <PermissionGuard permission="BOOKS_EDIT"><BookModal title={t("editBook")} action={updateCourseBook} trigger={<Button variant="ghost" size="sm">{t("editLabel")}</Button>} t={t} courseId={course.id} book={book} /></PermissionGuard>
                  <PermissionGuard anyOf={["BOOKS_DELETE", "FILES_DELETE"]}><AdminModal title={t("deleteBook")} size="md" trigger={<Button variant="ghost" color="destructive" size="sm">{t("delete")}</Button>}><form action={deleteCourseBook}><input type="hidden" name="bookId" value={book.id} /><Button type="submit" color="destructive" className="w-full">{t("confirmDelete")}</Button></form></AdminModal></PermissionGuard>
                </AdminActionsMenu>
              </div>
            </article>
          ))}
          {books.length === 0 && <div className="p-9 text-center"><FileText className="mx-auto size-7 text-muted-foreground" /><p className="mt-2 text-sm text-muted-foreground">{t("noBooksForSubject")}</p></div>}
        </div>
      </section>

      {totalPages > 1 && (
        <nav className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3" aria-label={t("pagination")}>
          <Button asChild variant="outline" size="sm"><Link aria-disabled={page <= 1} href={`?${queryString.toString()}${queryString.size ? "&" : ""}page=${Math.max(1, page - 1)}`}>{t("previous")}</Link></Button>
          <span className="text-sm text-muted-foreground">{page} / {totalPages}</span>
          <Button asChild variant="outline" size="sm"><Link aria-disabled={page >= totalPages} href={`?${queryString.toString()}${queryString.size ? "&" : ""}page=${Math.min(totalPages, page + 1)}`}>{t("next")}</Link></Button>
        </nav>
      )}
    </div>
  );
}

type Translator = Awaited<ReturnType<typeof getTranslations>>;
type BookData = { id: string; title: string; subject: BookSubject; isSecondary: boolean; status: BookStatus; isVisible: boolean };

function StatusBadge({ active, activeLabel, inactiveLabel }: { active: boolean; activeLabel: string; inactiveLabel: string }) {
  return <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${active ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"}`}>{active ? activeLabel : inactiveLabel}</span>;
}

function BookModal({ title, action, trigger, t, courseId, book }: { title: string; action: (data: FormData) => Promise<void>; trigger: ReactNode; t: Translator; courseId: string; book?: BookData }) {
  return (
    <AdminModal title={title} trigger={trigger}>
      <form action={action} className="grid gap-4 sm:grid-cols-2">
        <input type="hidden" name="courseId" value={courseId} />{book && <input type="hidden" name="bookId" value={book.id} />}
        <label className="grid gap-2 text-sm font-bold sm:col-span-2"><span>{t("fileTitle")}</span><input name="title" required maxLength={160} defaultValue={book?.title} /></label>
        <label className="grid gap-2 text-sm font-bold"><span>{t("subjectLabel")}</span><select name="subject" defaultValue={book?.subject ?? "math"}>{SUBJECTS.map((item) => <option key={item} value={item}>{t(item)}</option>)}</select></label>
        <label className="grid gap-2 text-sm font-bold"><span>{t("bookType")}</span><select name="bookType" defaultValue={book?.isSecondary ? "secondary" : "primary"}><option value="primary">{t("primaryBook")}</option><option value="secondary">{t("secondaryBook")}</option></select></label>
        <label className="grid gap-2 text-sm font-bold"><span>{t("availability")}</span><select name="status" defaultValue={book?.status ?? "available"}><option value="available">{t("available")}</option><option value="coming_soon">{t("comingSoon")}</option></select></label>
        <label className="grid gap-2 text-sm font-bold"><span>{t("visibility")}</span><select name="visibility" defaultValue={book?.isVisible === false ? "hidden" : "visible"}><option value="visible">{t("visible")}</option><option value="hidden">{t("hidden")}</option></select></label>
        <BookFilePicker required={!book} label={book ? t("replaceFileOptional") : t("fileLabel")} />
        <Button type="submit" color="brand" className="sm:col-span-2">{book ? t("saveChanges") : t("uploadFile")}</Button>
      </form>
    </AdminModal>
  );
}
