import { getLocale, getTranslations } from "next-intl/server";

import { getDateLocale } from "@/i18n/format";
import type { Prisma } from "@/app/generated/prisma/client";
import { AdminListFilters } from "@/components/admin/AdminListFilters";
import { AdminPagination } from "@/components/admin/AdminPagination";
import { PageHeader } from "@/components/admin/PageHeader";
import { requireAdminUser } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { getAdminMetadata } from "@/lib/seo";

const PAGE_SIZE = 25;

export async function generateMetadata() {
  return getAdminMetadata("errorsTitle");
}

function asRecord(value: Prisma.JsonValue | null): Record<string, Prisma.JsonValue> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, Prisma.JsonValue>
    : {};
}

function text(value: Prisma.JsonValue | undefined) {
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return String(value);
  return null;
}

function errorLabel(action: string, t: Awaited<ReturnType<typeof getTranslations>>) {
  const labels: Record<string, string> = {
    CLIENT_ERROR_REPORT: t("errorClient"),
    BOOK_DOWNLOAD_FAILED: t("errorBookDownload"),
    ADMIN_SAVE_CURRICULUM_BOOK_FAILED: t("errorBookSave"),
    JWT_ACCESS_TOKEN_ERROR: t("errorAccessToken"),
    JWT_VERIFICATION_FAILED: t("errorTokenVerification"),
    ENCRYPTION_FAILED: t("errorEncryption"),
    DECRYPTION_FAILED: t("errorDecryption"),
    SALLA_API_ERROR: t("errorSallaApi"),
    SALLA_TOKEN_READ_ERROR: t("errorSallaToken"),
  };
  return labels[action] ?? t("errorTechnical");
}

export default async function AdminErrorsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  await requireAdminUser({ anyOf: ["SETTINGS_VIEW", "ADMIN_DASHBOARD_VIEW"] });
  const [{ q = "", page: pageParam = "1" }, t, locale] = await Promise.all([
    searchParams,
    getTranslations("Admin"),
    getLocale(),
  ]);
  const page = Math.max(1, Number.parseInt(pageParam, 10) || 1);
  const normalizedQuery = q.trim().slice(0, 100);
  const errorScope: Prisma.AuditLogWhereInput = {
    OR: [
      { action: { contains: "ERROR" } },
      { action: { contains: "FAILED" } },
      { action: "CLIENT_ERROR_REPORT" },
    ],
  };
  const searchableMetadataFields = ["reference", "downloadId", "path", "phone", "studentPhone", "error", "reason", "failureCode"];
  const searchClauses: Prisma.AuditLogWhereInput[] = [
    { id: { contains: normalizedQuery } },
    { action: { contains: normalizedQuery } },
    ...searchableMetadataFields.map((field): Prisma.AuditLogWhereInput => ({ metadata: { path: `$.${field}`, string_contains: normalizedQuery } })),
  ];
  const where: Prisma.AuditLogWhereInput = normalizedQuery
    ? { AND: [errorScope, { OR: searchClauses }] }
    : errorScope;

  const [events, count] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: { id: true, action: true, metadata: true, createdAt: true },
    }),
    prisma.auditLog.count({ where }),
  ]);
  const totalPages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const formatDateTime = (date: Date) => new Intl.DateTimeFormat(getDateLocale(locale), { dateStyle: "medium", timeStyle: "short" }).format(date);
  const queryString = new URLSearchParams(q ? { q } : {});

  return (
    <div className="space-y-6">
      <PageHeader title={t("errorsTitle")} />
      <AdminListFilters query={q} placeholder={t("searchErrors")} filters={[]} />

      <section className="admin-data-table">
        <div className="admin-data-table-header hidden grid-cols-[minmax(0,1.1fr)_minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,.8fr)] gap-4 px-5 py-3 lg:grid">
          <span>{t("errorType")}</span><span>{t("errorContext")}</span><span>{t("errorReference")}</span><span>{t("errorTime")}</span>
        </div>
        <div className="admin-data-table-body divide-y divide-border">
          {events.map((event) => {
            const meta = asRecord(event.metadata);
            const reference = text(meta.reference) || text(meta.downloadId) || event.id;
            const path = text(meta.path);
            const phone = text(meta.phone) || text(meta.studentPhone);
            const error = text(meta.error) || text(meta.reason) || text(meta.failureCode);
            const userAgent = text(meta.userAgent);
            return (
              <article key={event.id} className="admin-data-table-row grid grid-cols-[minmax(0,1.1fr)_minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,.8fr)] gap-4 px-5 py-4 lg:items-start">
                <div data-label={t("errorType")} className="min-w-0">
                  <p className="font-black text-foreground">{errorLabel(event.action, t)}</p>
                  {error && <p className="mt-1 line-clamp-2 text-xs font-bold leading-5 text-destructive">{error}</p>}
                </div>
                <div data-label={t("errorContext")} className="min-w-0 space-y-1 text-xs text-muted-foreground">
                  {path ? <p className="truncate"><span className="font-black text-foreground">{t("errorPath")}:</span> <span dir="ltr">{path}</span></p> : <p>{t("noErrorPath")}</p>}
                  {phone && <p><span className="font-black text-foreground">{t("phoneColumn")}:</span> <span dir="ltr">{phone}</span></p>}
                  <details className="group">
                    <summary className="cursor-pointer font-black text-brand">{t("technicalDetails")}</summary>
                    <div className="mt-2 grid gap-1 rounded-xl bg-muted/40 p-3 text-[11px] leading-5">
                      <p><span className="font-black text-foreground">{t("errorActionCode")}:</span> <code dir="ltr" className="break-all">{event.action}</code></p>
                      {userAgent && <p><span className="font-black text-foreground">{t("downloadUserAgent")}:</span> <span dir="ltr" className="break-all">{userAgent}</span></p>}
                    </div>
                  </details>
                </div>
                <p data-label={t("errorReference")} dir="ltr" className="break-all font-mono text-xs font-bold text-foreground">{reference}</p>
                <p data-label={t("errorTime")} className="text-xs font-bold text-muted-foreground">{formatDateTime(event.createdAt)}</p>
              </article>
            );
          })}
          {events.length === 0 && <p className="p-10 text-center text-sm text-muted-foreground">{t("noErrors")}</p>}
        </div>
      </section>

      <AdminPagination page={page} totalPages={totalPages} previousLabel={t("previous")} nextLabel={t("next")} ariaLabel={t("errorsPagination")} baseQuery={queryString} />
    </div>
  );
}
