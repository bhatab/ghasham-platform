import { getAdminMetadata } from "@/lib/seo";
import { getTranslations } from "next-intl/server";

import { requireAdminUser } from "@/lib/admin";
import { PageHeader } from "@/components/admin/PageHeader";


export async function generateMetadata() {
  return getAdminMetadata("settingsTitle");
}

export default async function AdminSettingsPage() {
  await requireAdminUser({ permission: "SETTINGS_VIEW" });
  const t = await getTranslations("Admin");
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

    </div>
  );
}
