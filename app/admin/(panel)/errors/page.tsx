import { Bug, ExternalLink } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";

import type { Prisma } from "@/app/generated/prisma/client";
import { AdminListFilters } from "@/components/admin/AdminListFilters";
import { PageHeader } from "@/components/admin/PageHeader";
import { requireAdminUser } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { getAdminMetadata } from "@/lib/seo";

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

export default async function AdminErrorsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireAdminUser({ anyOf: ["SETTINGS_VIEW", "ADMIN_DASHBOARD_VIEW"] });
  const [{ q = "" }, t, locale, rawEvents] = await Promise.all([
    searchParams,
    getTranslations("Admin"),
    getLocale(),
    prisma.auditLog.findMany({
      where: {
        OR: [
          { action: { contains: "ERROR" } },
          { action: { contains: "FAILED" } },
          { action: "CLIENT_ERROR_REPORT" },
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 300,
      select: { id: true, action: true, metadata: true, createdAt: true },
    }),
  ]);
  const normalizedQuery = q.trim().toLowerCase().slice(0, 100);
  const events = normalizedQuery
    ? rawEvents.filter((event) => {
        const meta = asRecord(event.metadata);
        return [
          event.id, event.action, text(meta.reference), text(meta.downloadId), text(meta.path),
          text(meta.phone), text(meta.studentPhone), text(meta.error), text(meta.reason),
        ].filter(Boolean).some((value) => String(value).toLowerCase().includes(normalizedQuery));
      }).slice(0, 100)
    : rawEvents.slice(0, 100);
  const formatDateTime = (date: Date) => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "medium" }).format(date);

  return (
    <div className="space-y-6">
      <PageHeader title={t("errorsTitle")} />
      <AdminListFilters query={q} placeholder={t("searchErrors")} filters={[]} />


      <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
        <div className="divide-y divide-border">
          {events.map((event) => {
            const meta = asRecord(event.metadata);
            const reference = text(meta.reference) || text(meta.downloadId) || event.id;
            const path = text(meta.path);
            const phone = text(meta.phone) || text(meta.studentPhone);
            const error = text(meta.error) || text(meta.reason) || text(meta.failureCode);
            const userAgent = text(meta.userAgent);

            return (
              <article key={event.id} className="grid gap-4 p-5 lg:grid-cols-[minmax(0,.9fr)_minmax(0,1.3fr)_minmax(0,.8fr)]">
                <div>
                  <p className="flex items-center gap-2 font-black text-foreground"><Bug className="size-4 text-destructive" />{event.action}</p>
                  <p className="mt-2 text-xs text-muted-foreground">{formatDateTime(event.createdAt)}</p>
                </div>
                <div className="space-y-1.5 text-xs leading-6 text-muted-foreground">
                  <p>{t("errorReference")}: <code dir="ltr" className="break-all font-bold text-foreground">{reference}</code></p>
                  {path && <p>{t("errorPath")}: <code dir="ltr" className="break-all text-foreground">{path}</code></p>}
                  {phone && <p>{t("phoneColumn")}: <span dir="ltr" className="font-bold text-foreground">{phone}</span></p>}
                  {error && <p>{t("errorReason")}: <span className="font-bold text-foreground">{error}</span></p>}
                </div>
                <div>
                  {userAgent ? (
                    <p dir="ltr" className="break-all rounded-xl bg-muted/50 p-3 text-[11px] leading-5 text-muted-foreground">{userAgent}</p>
                  ) : (
                    <p className="text-xs text-muted-foreground">{t("noErrorContext")}</p>
                  )}
                  {path?.startsWith("/") && (
                    <a href={path} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-brand hover:underline">
                      {t("openPath")}<ExternalLink className="size-3" />
                    </a>
                  )}
                </div>
              </article>
            );
          })}
          {events.length === 0 && <p className="p-10 text-center text-sm text-muted-foreground">{t("noErrors")}</p>}
        </div>
      </section>
    </div>
  );
}
