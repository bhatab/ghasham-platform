import { getAdminMetadata } from "@/lib/seo";
import Link from "next/link";
import { Plus } from "lucide-react";
import { getTranslations } from "next-intl/server";

import type { Prisma } from "@/app/generated/prisma/client";

import { removeBan, upsertBan } from "@/actions/admin/access/write";
import { AdminActionsMenu } from "@/components/admin/AdminActionsMenu";
import { AdminListFilters } from "@/components/admin/AdminListFilters";
import { AdminModal } from "@/components/admin/AdminModal";
import { PageHeader } from "@/components/admin/PageHeader";
import { PermissionGuard } from "@/components/admin/PermissionGuard";
import { PhoneField } from "@/components/admin/PhoneField";
import { Button } from "@/components/ui/Button";
import { requireAdminUser } from "@/lib/admin";
import prisma from "@/lib/prisma";


export async function generateMetadata() {
  return getAdminMetadata("bannedUsers");
}

export default async function BansPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; type?: string; page?: string }>;
}) {
  await requireAdminUser({ anyOf: ["BANS_VIEW", "BANS_EDIT"] });
  const [{ q = "", type = "all", page: pageParam = "1" }, t] = await Promise.all([
    searchParams,
    getTranslations("Admin"),
  ]);
  const page = Math.max(1, Number.parseInt(pageParam, 10) || 1);
  const pageSize = 20;
  const normalizedQuery = q.trim().slice(0, 80);
  const where: Prisma.BannedUsersWhereInput = {
    ...(normalizedQuery ? { OR: [{ phone: { contains: normalizedQuery } }, { reason: { contains: normalizedQuery } }] } : {}),
    ...(type === "temporary" ? { type: "T" } : type === "permanent" ? { type: "P" } : {}),
  };
  const [entries, count] = await Promise.all([
    prisma.bannedUsers.findMany({ where, orderBy: { updatedAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize }),
    prisma.bannedUsers.count({ where }),
  ]);
  const totalPages = Math.max(1, Math.ceil(count / pageSize));
  const queryString = new URLSearchParams({ ...(q ? { q } : {}), ...(type !== "all" ? { type } : {}) });

  return (
    <div className="space-y-6">
      <PageHeader title={t("bannedUsers")} actions={
        <PermissionGuard permission="BANS_EDIT">
          <AdminModal title={t("banPhone")} trigger={<Button color="destructive"><Plus className="size-4" />{t("banPhone")}</Button>}>
            <form action={upsertBan} className="grid gap-4">
              <PhoneField id="ban-phone" label={t("studentNumber")} countryLabel={t("countryCode")} />
              <label className="grid gap-2 text-sm font-bold">{t("banType")}<select name="type"><option value="P">{t("permanentBan")}</option><option value="T">{t("temporaryBan")}</option></select></label>
              <label className="grid gap-2 text-sm font-bold">{t("banReason")}<textarea name="reason" maxLength={300} rows={3} /></label>
              <Button type="submit" color="destructive">{t("banPhone")}</Button>
            </form>
          </AdminModal>
        </PermissionGuard>
      } />

      <AdminListFilters
        query={q}
        placeholder={t("searchBans")}
        filters={[{
          name: "type",
          label: t("banType"),
          value: type,
          options: [
            { value: "all", label: t("all") },
            { value: "permanent", label: t("permanentBan") },
            { value: "temporary", label: t("temporaryBan") },
          ],
        }]}
      />

      <section className="admin-data-table">
        <div className="admin-data-table-header hidden grid-cols-[minmax(0,1fr)_minmax(0,.7fr)_minmax(0,1.5fr)_4rem] gap-4 px-5 py-3 md:grid"><span>{t("phoneColumn")}</span><span>{t("banType")}</span><span>{t("banReason")}</span><span>{t("actionsColumn")}</span></div>
        <div className="admin-data-table-body divide-y divide-border">
          {entries.map((entry) => (
            <article key={entry.id} className="admin-data-table-row grid grid-cols-[minmax(0,1fr)_minmax(0,.7fr)_minmax(0,1.5fr)_4rem] gap-4 px-5 py-4 md:items-center">
              <p data-label={t("phoneColumn")} dir="ltr" className="font-bold">{entry.phone}</p>
              <div data-label={t("banType")}><span className="w-fit rounded-full bg-destructive/10 px-2.5 py-1 text-xs font-bold text-destructive">{entry.type === "T" ? t("temporaryBan") : t("permanentBan")}</span></div>
              <p data-label={t("banReason")} className="text-sm text-muted-foreground">{entry.reason || t("noBanReason")}</p>
              <div data-label={t("actionsColumn")} className="admin-table-cell-actions">
                <PermissionGuard permission="BANS_EDIT"><AdminActionsMenu label={t("actionsColumn")}><form action={removeBan}><input type="hidden" name="id" value={entry.id} /><Button type="submit" variant="ghost" color="destructive" size="sm">{t("unban")}</Button></form></AdminActionsMenu></PermissionGuard>
              </div>
            </article>
          ))}
          {entries.length === 0 && <p className="p-10 text-center text-sm text-muted-foreground">{t("noBans")}</p>}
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
