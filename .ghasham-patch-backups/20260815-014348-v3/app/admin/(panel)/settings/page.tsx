import { getAdminMetadata } from "@/lib/seo";
import { getLocale, getTranslations } from "next-intl/server";

import { requireAdminUser } from "@/lib/admin";
import { PERMISSION_CATALOG, PERMISSION_GROUPS } from "@/lib/permissions";
import { PageHeader } from "@/components/admin/PageHeader";


export async function generateMetadata() {
  return getAdminMetadata("settingsTitle");
}

export default async function AdminSettingsPage() {
  await requireAdminUser({ permission: "SETTINGS_VIEW" });
  const [t, locale] = await Promise.all([getTranslations("Admin"), getLocale()]);
  const isArabic = locale === "ar";
  const checks = [
    { label: t("databaseConnection"), ready: Boolean(process.env.DATABASE_HOST && process.env.DATABASE_NAME) },
    { label: t("sessionSecurity"), ready: Boolean(process.env.JWT_SECRET) },
    { label: t("rateLimitService"), ready: Boolean(process.env.REDIS_URL) },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title={t("settingsTitle")} />

      <section className="grid gap-4 sm:grid-cols-3">
        {checks.map(({ label, ready }) => (
          <article key={label} className="flex min-h-32 flex-col justify-between rounded-2xl border border-border bg-card p-5 shadow-sm">
            <div className="flex items-center justify-end"><span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${ready ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive"}`}>{ready ? t("configured") : t("needsConfiguration")}</span></div>
            <h2 className="font-bold text-card-foreground">{label}</h2>
          </article>
        ))}
      </section>

      <section className="rounded-3xl border border-border bg-card p-5 shadow-sm sm:p-6">
        <h2 className="text-lg font-black text-card-foreground">{t("permissionCatalog")}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{t("permissionCatalogDescription")}</p>
        <div className="mt-5 grid gap-4 lg:grid-cols-2">
          {PERMISSION_GROUPS.map((group) => (
            <article key={group.key} className="rounded-2xl border border-border bg-muted/30 p-4">
              <h3 className="font-black text-foreground">{isArabic ? group.nameAr : group.name}</h3>
              <div className="mt-3 grid gap-2">
                {PERMISSION_CATALOG.filter((permission) => permission.group === group.key).map((permission) => (
                  <div key={permission.key} className="grid grid-cols-[auto_1fr] gap-x-3 rounded-xl bg-background p-3">
                    <span className="grid size-8 place-items-center rounded-lg bg-brand/10 text-xs font-black text-brand">{permission.id}</span>
                    <div className="min-w-0"><code dir="ltr" className="block truncate text-start text-xs font-bold text-foreground">{permission.key}</code><p className="mt-1 text-xs text-muted-foreground">{isArabic ? permission.nameAr : permission.name}</p></div>
                  </div>
                ))}
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
