import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, Atom, Beaker, Calculator, FileText, FlaskConical, Plus } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import type { BookStatus, BookSubject } from "@/app/generated/prisma/enums";
import type { Prisma } from "@/app/generated/prisma/client";
import { deleteCourseBook, moveCourseBook, updateCourseBook, uploadCourseBook } from "@/actions/admin/books/write";
import { AdminActionsMenu } from "@/components/admin/AdminActionsMenu";
import { AdminListFilters } from "@/components/admin/AdminListFilters";
import { AdminModal } from "@/components/admin/AdminModal";
import { BookFilePicker } from "@/components/admin/BookFilePicker";
import { PageHeader } from "@/components/admin/PageHeader";
import { PermissionGuard } from "@/components/admin/PermissionGuard";
import { Button } from "@/components/ui/Button";
import { requireAdminCourseAccess } from "@/lib/admin";
import { getProtectedBookUrl } from "@/lib/book-files";
import prisma from "@/lib/prisma";
import { getAdminMetadata } from "@/lib/seo";

const SUBJECTS = [
  { key: "math", icon: Calculator, color: "bg-math/10 text-math" },
  { key: "physics", icon: Atom, color: "bg-physics/10 text-physics" },
  { key: "chemistry", icon: Beaker, color: "bg-chemistry/10 text-chemistry" },
  { key: "biology", icon: FlaskConical, color: "bg-biology/10 text-biology" },
] as const;
const STATUSES = ["available", "coming_soon"] as const;
type StatusFilter = (typeof STATUSES)[number];

export async function generateMetadata() { return getAdminMetadata("courseBooksTitle"); }

export default async function CourseBooksPage({ params, searchParams }: { params: Promise<{ courseId: string }>; searchParams: Promise<{ q?: string; curriculum?: string; status?: string; visibility?: string }> }) {
  const { courseId } = await params;
  const { permissions } = await requireAdminCourseAccess(courseId, { anyOf: ["BOOKS_VIEW", "BOOKS_CREATE", "BOOKS_EDIT", "BOOKS_DELETE", "FILES_VIEW", "FILES_UPLOAD", "FILES_DELETE"] });
  const [{ q = "", curriculum = "all", status = "all", visibility = "all" }, t, course, curricula] = await Promise.all([
    searchParams,
    getTranslations("Admin"),
    prisma.availableCourses.findUnique({ where: { id: courseId }, select: { id: true } }),
    prisma.curriculum.findMany({ where: { courseId }, orderBy: [{ subject: "asc" }, { sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true, name: true, subject: true, hasBooks: true, isVisible: true } }),
  ]);
  if (!course) notFound();
  const normalizedQuery = q.trim().slice(0, 100);
  const statusFilter = STATUSES.includes(status as StatusFilter) ? status as BookStatus : null;
  const validCurriculum = curriculum !== "all" && curricula.some((item) => item.id === curriculum) ? curriculum : null;
  const where: Prisma.BooksWhereInput = {
    courseId,
    ...(normalizedQuery ? { title: { contains: normalizedQuery } } : {}),
    ...(validCurriculum ? { curriculumId: validCurriculum } : {}),
    ...(statusFilter ? { status: statusFilter } : {}),
    ...(visibility === "visible" ? { isVisible: true } : visibility === "hidden" ? { isVisible: false } : {}),
  };
  const books = await prisma.books.findMany({
    where,
    orderBy: [{ subject: "asc" }, { sortOrder: "asc" }, { createdAt: "asc" }],
    select: {
      id: true, title: true, subject: true, filePath: true, isSecondary: true, status: true, isVisible: true, curriculumId: true, sortOrder: true,
      curriculum: { select: { id: true, name: true } },
      _count: { select: { downloads: { where: { status: "success", user: { isAdmin: false, permissions: "0" } } } } },
    },
    take: 250,
  });
  const bookCurricula = curricula.filter((item) => item.hasBooks);

  return <div className="space-y-6">
    <PageHeader title={t("courseBooksTitle")} description={t("courseBooksDescription")} />
    <AdminListFilters query={q} placeholder={t("searchBooks")} filters={[
      { name: "curriculum", label: t("curriculumName"), value: curriculum, options: [{ value: "all", label: t("allCurricula") }, ...curricula.map((item) => ({ value: item.id, label: `${item.name} · ${t(item.subject)}` }))] },
      { name: "status", label: t("availability"), value: status, options: [{ value: "all", label: t("all") }, { value: "available", label: t("available") }, { value: "coming_soon", label: t("comingSoon") }] },
      { name: "visibility", label: t("visibility"), value: visibility, options: [{ value: "all", label: t("all") }, { value: "visible", label: t("visible") }, { value: "hidden", label: t("hidden") }] },
    ]} />

    <div className="grid gap-5 xl:grid-cols-2">
      {SUBJECTS.map(({ key, icon: Icon, color }) => {
        const rows = books.filter((book) => book.subject === key);
        const subjectCurricula = bookCurricula.filter((item) => item.subject === key);
        return <section key={key} className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
          <div className="flex items-center justify-between gap-3 border-b border-border bg-muted/35 px-5 py-4"><div className="flex items-center gap-3"><span className={`grid size-10 place-items-center rounded-xl ${color}`}><Icon className="size-5" /></span><div><h2 className="font-black">{t(key)}</h2><p className="text-xs text-muted-foreground">{t("booksCountCompact", { count: rows.length })}</p></div></div>
            <PermissionGuard anyOf={["BOOKS_CREATE", "FILES_UPLOAD"]}>{subjectCurricula.length ? <BookModal title={t("uploadBookTitle")} action={uploadCourseBook} trigger={<Button size="sm" color="brand"><Plus className="size-4" />{t("addBook")}</Button>} t={t} courseId={course.id} curricula={bookCurricula} defaultSubject={key} /> : <Button size="sm" variant="outline" disabled>{t("addCurriculumFirst")}</Button>}</PermissionGuard>
          </div>
          <div className="divide-y divide-border">
            {rows.map((book, index) => <article key={book.id} className="p-4 sm:p-5"><div className="flex flex-wrap items-center justify-between gap-3"><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><p className="font-black text-foreground">{book.title}</p><StatusBadge active={book.status === "available"} activeLabel={t("available")} inactiveLabel={t("comingSoon")} /><StatusBadge active={book.isVisible} activeLabel={t("visible")} inactiveLabel={t("hidden")} /></div><p className="mt-1.5 text-xs text-muted-foreground">{book.curriculum?.name ?? t("unassignedCurriculum")} · {book.isSecondary ? t("secondaryBook") : t("primaryBook")} · {t("downloadsCount", { count: book._count.downloads })}</p></div><div className="flex items-center gap-1">
              <PermissionGuard permission="BOOKS_EDIT"><form action={moveCourseBook}><input type="hidden" name="bookId" value={book.id} /><input type="hidden" name="direction" value="up" /><Button type="submit" size="icon" variant="ghost" disabled={index === 0} title={t("moveUp")}><ArrowUp className="size-4" /></Button></form><form action={moveCourseBook}><input type="hidden" name="bookId" value={book.id} /><input type="hidden" name="direction" value="down" /><Button type="submit" size="icon" variant="ghost" disabled={index === rows.length - 1} title={t("moveDown")}><ArrowDown className="size-4" /></Button></form></PermissionGuard>
              <AdminActionsMenu label={t("actionsColumn")}><PermissionGuard anyOf={["BOOKS_VIEW", "FILES_VIEW"]}><Button asChild variant="ghost" size="sm"><Link href={getProtectedBookUrl(book)}>{t("download")}</Link></Button></PermissionGuard>{permissions.can("USERS_VIEW") && <Button asChild variant="ghost" size="sm"><Link href={`/admin/courses/${course.id}/books/${book.id}/downloads`}>{t("downloadRecordsTitle")}</Link></Button>}<PermissionGuard permission="BOOKS_EDIT"><BookModal title={t("editBook")} action={updateCourseBook} trigger={<Button variant="ghost" size="sm">{t("editLabel")}</Button>} t={t} courseId={course.id} curricula={bookCurricula} book={book} /></PermissionGuard><PermissionGuard anyOf={["BOOKS_DELETE", "FILES_DELETE"]}><AdminModal title={t("deleteBook")} size="md" trigger={<Button variant="ghost" color="destructive" size="sm">{t("delete")}</Button>}><form action={deleteCourseBook} className="grid gap-4"><input type="hidden" name="bookId" value={book.id} /><p className="text-sm text-muted-foreground">{t("deleteBookWarning")}</p><Button type="submit" color="destructive">{t("confirmDelete")}</Button></form></AdminModal></PermissionGuard></AdminActionsMenu>
            </div></div></article>)}
            {rows.length === 0 && <div className="p-8 text-center"><FileText className="mx-auto size-7 text-muted-foreground" /><p className="mt-2 text-sm text-muted-foreground">{t("noBooksForSubject")}</p></div>}
          </div>
        </section>;
      })}
    </div>
  </div>;
}

type Translator = Awaited<ReturnType<typeof getTranslations>>;
type CurriculumOption = { id: string; name: string; subject: BookSubject; hasBooks: boolean };
type BookData = { id: string; title: string; subject: BookSubject; isSecondary: boolean; status: BookStatus; isVisible: boolean; curriculumId: string | null };
function StatusBadge({ active, activeLabel, inactiveLabel }: { active: boolean; activeLabel: string; inactiveLabel: string }) { return <span className={`rounded-full px-2 py-1 text-[11px] font-bold ${active ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"}`}>{active ? activeLabel : inactiveLabel}</span>; }
function BookModal({ title, action, trigger, t, courseId, curricula, book, defaultSubject }: { title: string; action: (data: FormData) => Promise<void>; trigger: ReactNode; t: Translator; courseId: string; curricula: CurriculumOption[]; book?: BookData; defaultSubject?: BookSubject }) {
  const selected = book?.curriculumId ?? curricula.find((item) => item.subject === (defaultSubject ?? book?.subject ?? "math"))?.id ?? "";
  return <AdminModal title={title} size="lg" trigger={trigger}><form action={action} className="grid gap-4 sm:grid-cols-2"><input type="hidden" name="courseId" value={courseId} />{book && <input type="hidden" name="bookId" value={book.id} />}<label className="grid gap-2 text-sm font-bold sm:col-span-2">{t("fileTitle")}<input name="title" required maxLength={160} defaultValue={book?.title ?? ""} /></label><label className="grid gap-2 text-sm font-bold sm:col-span-2">{t("curriculumName")}<select name="curriculumId" defaultValue={selected} required><option value="" disabled>{t("chooseCurriculum")}</option>{SUBJECTS.map((subject) => <optgroup key={subject.key} label={t(subject.key)}>{curricula.filter((item) => item.subject === subject.key).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</optgroup>)}</select></label><label className="grid gap-2 text-sm font-bold">{t("bookType")}<select name="bookType" defaultValue={book?.isSecondary ? "secondary" : "primary"}><option value="primary">{t("primaryBook")}</option><option value="secondary">{t("secondaryBook")}</option></select></label><label className="grid gap-2 text-sm font-bold">{t("availability")}<select name="status" defaultValue={book?.status ?? "available"}><option value="available">{t("available")}</option><option value="coming_soon">{t("comingSoon")}</option></select></label><label className="grid gap-2 text-sm font-bold">{t("visibility")}<select name="visibility" defaultValue={book?.isVisible === false ? "hidden" : "visible"}><option value="visible">{t("visible")}</option><option value="hidden">{t("hidden")}</option></select></label><div /><BookFilePicker required={!book} label={book ? t("replaceFileOptional") : t("fileLabel")} /><Button type="submit" color="brand" className="sm:col-span-2">{book ? t("saveChanges") : t("uploadFile")}</Button></form></AdminModal>;
}
