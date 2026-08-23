import Link from "next/link";
import { ArrowDown, ArrowUp, Atom, Beaker, BookOpenCheck, Calculator, Eye, EyeOff, FileUp, FlaskConical, RefreshCw, Trash2 } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import {
  moveCurriculumBook,
  removeCurriculumBookFile,
  saveCurriculumBookFile,
  setCurriculumBookVisibility,
} from "@/actions/admin/books/write";
import { AdminActionsMenu } from "@/components/admin/AdminActionsMenu";
import { AdminListFilters } from "@/components/admin/AdminListFilters";
import { AdminModal } from "@/components/admin/AdminModal";
import { BookFilePicker } from "@/components/admin/BookFilePicker";
import { HoldToConfirmButton } from "@/components/admin/HoldToConfirmButton";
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

export async function generateMetadata() { return getAdminMetadata("courseBooksTitle"); }

export default async function CourseBooksPage({
  params,
  searchParams,
}: {
  params: Promise<{ courseId: string }>;
  searchParams: Promise<{ q?: string; availability?: string; visibility?: string }>;
}) {
  const { courseId } = await params;
  const { permissions } = await requireAdminCourseAccess(courseId, { anyOf: ["BOOKS_VIEW", "BOOKS_CREATE", "BOOKS_EDIT", "BOOKS_DELETE", "FILES_VIEW", "FILES_UPLOAD", "FILES_DELETE"] });
  const [{ q = "", availability = "all", visibility = "all" }, t, course, curricula] = await Promise.all([
    searchParams,
    getTranslations("Admin"),
    prisma.availableCourses.findUnique({ where: { id: courseId }, select: { id: true } }),
    prisma.curriculum.findMany({
      where: { courseId },
      orderBy: [{ subject: "asc" }, { bookSortOrder: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        name: true,
        subject: true,
        bookVisible: true,
        bookSortOrder: true,
        book: {
          select: {
            id: true,
            filePath: true,
            _count: { select: { downloads: { where: { status: "success", user: { isAdmin: false, permissions: "0" } } } } },
          },
        },
      },
    }),
  ]);
  if (!course) notFound();

  const normalizedQuery = q.trim().toLocaleLowerCase().slice(0, 100);
  const visibleRows = curricula.filter((item) => {
    const book = item.book;
    const hasFile = Boolean(book?.filePath);
    if (normalizedQuery && !item.name.toLocaleLowerCase().includes(normalizedQuery)) return false;
    if (availability === "available" && !hasFile) return false;
    if (availability === "coming_soon" && hasFile) return false;
    if (visibility === "visible" && !item.bookVisible) return false;
    if (visibility === "hidden" && item.bookVisible) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      <PageHeader title={t("courseBooksTitle")} description={t("courseBooksDescription")} />
      <AdminListFilters
        query={q}
        placeholder={t("searchCurricula")}
        filters={[
          { name: "availability", label: t("availability"), value: availability, options: [{ value: "all", label: t("all") }, { value: "available", label: t("available") }, { value: "coming_soon", label: t("comingSoon") }] },
          { name: "visibility", label: t("visibility"), value: visibility, options: [{ value: "all", label: t("all") }, { value: "visible", label: t("visible") }, { value: "hidden", label: t("hidden") }] },
        ]}
      />

      <div className="grid gap-5 xl:grid-cols-2">
        {SUBJECTS.map(({ key, icon: Icon, color }) => {
          const rows = visibleRows.filter((item) => item.subject === key);
          const allSubjectRows = curricula.filter((item) => item.subject === key);
          return (
            <section key={key} className="relative rounded-2xl border border-border bg-card shadow-sm">
              <div className="flex items-center gap-3 rounded-t-2xl border-b border-border bg-muted/35 px-5 py-4">
                <span className={`grid size-10 place-items-center rounded-xl ${color}`}><Icon className="size-5" /></span>
                <h2 className="font-black">{t(key)}</h2>
              </div>
              <div className="divide-y divide-border">
                {rows.map((curriculum) => {
                  const book = curriculum.book ?? null;
                  const downloadUrl = book ? getProtectedBookUrl(book) : null;
                  const hasFile = Boolean(downloadUrl);
                  const absoluteIndex = allSubjectRows.findIndex((item) => item.id === curriculum.id);
                  return (
                    <article key={curriculum.id} className="p-4 sm:p-5">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="truncate font-black text-foreground">{curriculum.name}</p>
                            <span className={`rounded-full px-2.5 py-1 text-[11px] font-black ${hasFile ? "bg-success/10 text-success" : "bg-amber-500/10 text-amber-700 dark:text-amber-300"}`}>{hasFile ? t("available") : t("comingSoon")}</span>
                            {!curriculum.bookVisible && <span className="rounded-full bg-muted px-2.5 py-1 text-[11px] font-black text-muted-foreground">{t("hidden")}</span>}
                          </div>
                          {book ? <p className="mt-1.5 text-xs text-muted-foreground">{t("downloadsCount", { count: book._count.downloads })}</p> : null}
                        </div>

                        <div className="flex items-center justify-end gap-1">
                          <PermissionGuard permission="BOOKS_EDIT">
                            <form action={moveCurriculumBook}><input type="hidden" name="curriculumId" value={curriculum.id} /><input type="hidden" name="direction" value="up" /><Button type="submit" size="icon" variant="ghost" disabled={absoluteIndex <= 0} title={t("moveUp")}><ArrowUp className="size-4" /></Button></form>
                            <form action={moveCurriculumBook}><input type="hidden" name="curriculumId" value={curriculum.id} /><input type="hidden" name="direction" value="down" /><Button type="submit" size="icon" variant="ghost" disabled={absoluteIndex < 0 || absoluteIndex >= allSubjectRows.length - 1} title={t("moveDown")}><ArrowDown className="size-4" /></Button></form>
                          </PermissionGuard>

                          <AdminActionsMenu label={t("actionsColumn")}>
                            <PermissionGuard anyOf={["BOOKS_CREATE", "BOOKS_EDIT", "FILES_UPLOAD"]}>
                              <AdminModal
                                title={hasFile ? t("replaceBookFile") : t("uploadBookFile")}
                                size="md"
                                trigger={<Button variant="ghost" size="sm">{hasFile ? <RefreshCw className="size-4" /> : <FileUp className="size-4" />}{hasFile ? t("replaceFile") : t("uploadFile")}</Button>}
                              >
                                <form action={saveCurriculumBookFile} className="grid gap-4">
                                  <input type="hidden" name="curriculumId" value={curriculum.id} />
                                  <BookFilePicker required label={t("pdfFile")} />
                                  <Button type="submit" color="brand">{hasFile ? t("replaceFile") : t("uploadFile")}</Button>
                                </form>
                              </AdminModal>
                            </PermissionGuard>

                            {downloadUrl && <PermissionGuard anyOf={["BOOKS_VIEW", "FILES_VIEW"]}><Button asChild variant="ghost" size="sm"><Link href={downloadUrl}><BookOpenCheck className="size-4" />{t("download")}</Link></Button></PermissionGuard>}
                            {book && permissions.can("USERS_VIEW") && <Button asChild variant="ghost" size="sm"><Link href={`/admin/courses/${course.id}/books/${book.id}/downloads`}>{t("downloadRecordsTitle")}</Link></Button>}

                            <PermissionGuard permission="BOOKS_EDIT">
                              <form action={setCurriculumBookVisibility}>
                                <input type="hidden" name="curriculumId" value={curriculum.id} />
                                <input type="hidden" name="visible" value={curriculum.bookVisible ? "false" : "true"} />
                                <Button type="submit" variant="ghost" size="sm">{curriculum.bookVisible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}{curriculum.bookVisible ? t("hideBook") : t("showBook")}</Button>
                              </form>
                            </PermissionGuard>

                            {hasFile && <PermissionGuard anyOf={["BOOKS_DELETE", "FILES_DELETE"]}>
                              <AdminModal title={t("removeBookFile")} size="md" trigger={<Button variant="ghost" color="destructive" size="sm"><Trash2 className="size-4" />{t("removeFile")}</Button>}>
                                <form action={removeCurriculumBookFile} className="grid gap-4">
                                  <input type="hidden" name="curriculumId" value={curriculum.id} />
                                  <p className="text-sm leading-6 text-muted-foreground">{t("removeBookFileWarning")}</p>
                                  <HoldToConfirmButton label={t("holdToRemoveFile")} holdingLabel={t("keepHolding")} />
                                </form>
                              </AdminModal>
                            </PermissionGuard>}
                          </AdminActionsMenu>
                        </div>
                      </div>
                    </article>
                  );
                })}
                {rows.length === 0 && <div className="p-8 text-center"><BookOpenCheck className="mx-auto size-7 text-muted-foreground" /><p className="mt-2 text-sm text-muted-foreground">{t("noMatchingBooks")}</p></div>}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
