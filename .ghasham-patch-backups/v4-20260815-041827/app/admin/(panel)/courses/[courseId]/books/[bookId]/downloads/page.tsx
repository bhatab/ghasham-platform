import Link from "next/link";
import { ArrowRight, Download } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/components/ui/Button";
import { requireAdminCourseAccess } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { getAdminMetadata } from "@/lib/seo";

export async function generateMetadata() {
  return getAdminMetadata("courseBookDownloadsTitle");
}

export default async function BookDownloadsPage({
  params,
  searchParams,
}: {
  params: Promise<{ courseId: string; bookId: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { courseId, bookId } = await params;
  await requireAdminCourseAccess(courseId, { allOf: ["BOOKS_VIEW", "USERS_VIEW"] });
  const [{ page: pageParam = "1" }, t, locale, book] = await Promise.all([
    searchParams,
    getTranslations("Admin"),
    getLocale(),
    prisma.books.findFirst({
      where: { id: bookId, courseId },
      select: { id: true, title: true },
    }),
  ]);
  if (!book) notFound();

  const page = Math.max(1, Number.parseInt(pageParam, 10) || 1);
  const pageSize = 30;
  const [downloads, count] = await Promise.all([
    prisma.bookDownload.findMany({
      where: { bookId },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        fileName: true,
        ipAddress: true,
        userAgent: true,
        status: true,
        failureCode: true,
        createdAt: true,
        completedAt: true,
        user: { select: { id: true, firstName: true, lastName: true, phone: true, isActive: true } },
      },
    }),
    prisma.bookDownload.count({ where: { bookId } }),
  ]);
  const totalPages = Math.max(1, Math.ceil(count / pageSize));
  const formatDateTime = (date: Date) => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(date);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("downloadRecordsTitle")}
        description={`${book.title} · ${count} ${t("downloadsColumn")}`}
        actions={
          <Button asChild variant="outline">
            <Link href={`/admin/courses/${courseId}/books`}><ArrowRight className="size-4 rtl:rotate-0 ltr:rotate-180" />{t("backToBooks")}</Link>
          </Button>
        }
      />

      <p className="max-w-3xl text-sm leading-7 text-muted-foreground">{t("downloadRecordDescription")}</p>

      <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
        <div className="border-b border-border bg-muted/40 px-5 py-4">
          <h2 className="flex items-center gap-2 font-black"><Download className="size-4" />{book.title}</h2>
        </div>
        <div className="divide-y divide-border">
          {downloads.map((download) => {
            const studentName = [download.user.firstName, download.user.lastName].filter(Boolean).join(" ") || "—";
            return (
              <article key={download.id} className="grid gap-4 p-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,.9fr)_minmax(0,.75fr)]">
                <div>
                  <Link href={`/admin/students?q=${encodeURIComponent(download.user.phone)}`} className="font-black text-foreground hover:text-brand hover:underline">{studentName}</Link>
                  <p dir="ltr" className="mt-1 text-sm text-muted-foreground">{download.user.phone}</p>
                  <p className="mt-2 text-xs text-muted-foreground">{t("studentId")}: <code dir="ltr">{download.user.id}</code></p>
                </div>
                <div className="text-xs leading-6 text-muted-foreground">
                  <p>{t("downloadId")}: <code dir="ltr" className="font-bold text-foreground">{download.id}</code></p>
                  <p>{t("downloadTime")}: {formatDateTime(download.createdAt)}</p>
                  <p>{t("ipAddress")}: <span dir="ltr">{download.ipAddress || "—"}</span></p>
                  <p>{t("downloadFailureCode")}: <span dir="ltr">{download.failureCode || "—"}</span></p>
                </div>
                <div>
                  <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${download.status === "success" ? "bg-success/10 text-success" : download.status === "blocked" ? "bg-destructive/10 text-destructive" : "bg-amber-500/10 text-amber-700 dark:text-amber-300"}`}>
                    {t(`downloadStatus.${download.status}`)}
                  </span>
                  {download.userAgent && <p dir="ltr" className="mt-3 break-all rounded-lg bg-muted/50 p-2 text-[11px] leading-5 text-muted-foreground">{download.userAgent}</p>}
                </div>
              </article>
            );
          })}
          {downloads.length === 0 && <p className="p-10 text-center text-sm text-muted-foreground">{t("noBookDownloads")}</p>}
        </div>
      </section>

      {totalPages > 1 && (
        <nav className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3">
          <Button asChild variant="outline" size="sm"><Link href={`?page=${Math.max(1, page - 1)}`}>{t("previous")}</Link></Button>
          <span className="text-sm text-muted-foreground">{page} / {totalPages}</span>
          <Button asChild variant="outline" size="sm"><Link href={`?page=${Math.min(totalPages, page + 1)}`}>{t("next")}</Link></Button>
        </nav>
      )}
    </div>
  );
}
