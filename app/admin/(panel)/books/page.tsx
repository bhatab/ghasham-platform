import Link from "next/link";
import { BookOpen, Download, Settings2 } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";

import type { Prisma } from "@/app/generated/prisma/client";
import { AdminListFilters } from "@/components/admin/AdminListFilters";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/components/ui/Button";
import { requireAdminUser } from "@/lib/admin";
import { getCourseDisplayName } from "@/lib/course-code";
import prisma from "@/lib/prisma";
import { getAdminMetadata } from "@/lib/seo";

export async function generateMetadata() {
  return getAdminMetadata("booksTitle");
}

export default async function AdminBooksPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const { user, permissions } = await requireAdminUser({
    anyOf: ["BOOKS_VIEW", "BOOKS_CREATE", "BOOKS_EDIT", "BOOKS_DELETE", "FILES_VIEW", "FILES_UPLOAD", "FILES_DELETE"],
  });
  const [{ q = "", page: pageParam = "1" }, t, courseT, locale] = await Promise.all([
    searchParams,
    getTranslations("Admin"),
    getTranslations("MyContent"),
    getLocale(),
  ]);

  const page = Math.max(1, Number.parseInt(pageParam, 10) || 1);
  const pageSize = 30;
  const normalizedQuery = q.trim().slice(0, 100);
  const where: Prisma.BooksWhereInput = {
    ...(!user.isAdmin
      ? { course: { activatedCourses: { some: { userId: user.id, isActive: true } } } }
      : {}),
    ...(normalizedQuery
      ? {
          OR: [
            { title: { contains: normalizedQuery } },
            { course: { shortCode: { contains: normalizedQuery } } },
          ],
        }
      : {}),
  };

  const [books, count] = await Promise.all([
    prisma.books.findMany({
      where,
      orderBy: [{ updatedAt: "desc" }, { title: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        title: true,
        subject: true,
        status: true,
        isVisible: true,
        updatedAt: true,
        course: { select: { id: true, shortCode: true } },
        _count: { select: { downloads: { where: { status: "success" } } } },
      },
    }),
    prisma.books.count({ where }),
  ]);
  const totalPages = Math.max(1, Math.ceil(count / pageSize));
  const formatDate = (date: Date) =>
    new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(date);

  return (
    <div className="space-y-6">
      <PageHeader title={t("booksTitle")} />
      <AdminListFilters query={q} placeholder={t("searchBooks")} filters={[]} />

      <section className="admin-data-table">
        <div className="flex items-center justify-between border-b border-border bg-muted/40 px-5 py-4">
          <div>
            <h2 className="font-black text-foreground">{t("currentBooks")}</h2>
            <p className="mt-1 text-xs text-muted-foreground">{t("booksDescription")}</p>
          </div>
          <span className="rounded-full bg-background px-2.5 py-1 text-xs font-bold text-muted-foreground">{count}</span>
        </div>
        <div className="admin-data-table-header hidden grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_.7fr_.7fr_.75fr_minmax(0,1fr)] gap-3 px-5 py-3 md:grid">
          <span>{t("fileTitle")}</span>
          <span>{t("courseLabel")}</span>
          <span>{t("subjectLabel")}</span>
          <span>{t("statusColumn")}</span>
          <span>{t("downloadsColumn")}</span>
          <span>{t("actionsColumn")}</span>
        </div>
        <div className="admin-data-table-body divide-y divide-border">
          {books.map((book) => {
            const courseName = getCourseDisplayName(book.course.shortCode, (key) => courseT(key));
            return (
              <article key={book.id} className="admin-data-table-row grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_.7fr_.7fr_.75fr_minmax(0,1fr)] gap-3 px-5 py-4 md:items-center">
                <div data-label={t("fileTitle")} className="min-w-0">
                  <p className="truncate font-bold text-foreground">{book.title}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{formatDate(book.updatedAt)}</p>
                </div>
                <p data-label={t("courseLabel")} className="text-sm font-bold text-foreground">{courseName}</p>
                <p data-label={t("subjectLabel")} className="text-sm text-muted-foreground">{t(book.subject)}</p>
                <div data-label={t("statusColumn")} className="flex flex-wrap gap-1.5">
                  <span className={`rounded-full px-2 py-1 text-[11px] font-bold ${book.status === "available" ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"}`}>
                    {book.status === "available" ? t("available") : t("comingSoon")}
                  </span>
                  {!book.isVisible && <span className="rounded-full bg-amber-500/10 px-2 py-1 text-[11px] font-bold text-amber-700 dark:text-amber-400">{t("hidden")}</span>}
                </div>
                <div data-label={t("downloadsColumn")}>
                  {permissions.can("USERS_VIEW") ? (
                    <Link href={`/admin/courses/${book.course.id}/books/${book.id}/downloads`} className="inline-flex items-center gap-1.5 rounded-lg bg-brand/10 px-2.5 py-1 text-sm font-black text-brand transition hover:bg-brand/15">
                      <Download className="size-3.5" />{book._count.downloads}
                    </Link>
                  ) : (
                    <span className="text-sm font-bold">{book._count.downloads}</span>
                  )}
                </div>
                <div data-label={t("actionsColumn")} className="flex flex-wrap gap-2">
                  <Button asChild size="sm" variant="outline"><Link href={`/admin/courses/${book.course.id}/books`}><Settings2 className="size-4" />{t("manage")}</Link></Button>
                  {permissions.can("USERS_VIEW") && (
                    <Button asChild size="sm" variant="ghost"><Link href={`/admin/courses/${book.course.id}/books/${book.id}/downloads`}><Download className="size-4" />{t("downloadRecords")}</Link></Button>
                  )}
                </div>
              </article>
            );
          })}
          {books.length === 0 && (
            <div className="p-10 text-center">
              <BookOpen className="mx-auto size-8 text-muted-foreground" />
              <p className="mt-3 text-sm font-bold text-muted-foreground">{t("noResults")}</p>
            </div>
          )}
        </div>
      </section>

      {totalPages > 1 && (
        <nav className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3" aria-label={t("pagination")}>
          <Button asChild variant="outline" size="sm"><Link aria-disabled={page <= 1} href={`?${new URLSearchParams({ ...(q ? { q } : {}), page: String(Math.max(1, page - 1)) })}`}>{t("previous")}</Link></Button>
          <span className="text-sm text-muted-foreground">{page} / {totalPages}</span>
          <Button asChild variant="outline" size="sm"><Link aria-disabled={page >= totalPages} href={`?${new URLSearchParams({ ...(q ? { q } : {}), page: String(Math.min(totalPages, page + 1)) })}`}>{t("next")}</Link></Button>
        </nav>
      )}
    </div>
  );
}
