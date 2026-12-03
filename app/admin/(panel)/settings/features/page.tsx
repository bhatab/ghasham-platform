import { getTranslations } from "next-intl/server";

import { saveFeatureFlag } from "@/actions/admin/feature-flags";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/components/ui/button";
import { requireAdminUser } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { getAdminMetadata } from "@/lib/seo";

export async function generateMetadata() {
  return getAdminMetadata("settingsTitle");
}

export default async function AdminFeatureFlagsPage() {
  const { user, permissions } = await requireAdminUser({ anyOf: ["SETTINGS_VIEW", "SETTINGS_EDIT"] });
  const [t, flags] = await Promise.all([
    getTranslations("Admin"),
    prisma.featureFlag.findMany({ orderBy: [{ updatedAt: "desc" }, { key: "asc" }] }),
  ]);
  const canEdit = user.isAdmin || permissions.can("SETTINGS_EDIT");
  const statusLabel = (status: string) => status === "ON" ? t("flagOn") : status === "BETA" ? t("flagBeta") : t("flagOff");
  const flagLabels = { status: t("flagStatus"), off: t("flagOff"), on: t("flagOn"), beta: t("flagBeta"), betaPercent: t("betaPercent"), variantAPercent: t("variantAPercent") };

  return (
    <div className="space-y-6">
      <PageHeader title={t("featureFlagsTitle")} />
      <p className="text-sm leading-6 text-muted-foreground">{t("featureFlagsDescription")}</p>

      {canEdit && <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="mb-4 font-black">{t("createFeatureFlag")}</h2>
        <form action={saveFeatureFlag} className="grid gap-3 md:grid-cols-2">
          <label className="grid gap-1 text-sm font-bold">{t("flagKey")}<input name="key" required minLength={2} maxLength={80} pattern="[a-z][a-z0-9._-]{1,79}" className="min-h-10 rounded-lg border border-border bg-background px-3 font-mono" /></label>
          <label className="grid gap-1 text-sm font-bold">{t("flagName")}<input name="name" required maxLength={120} className="min-h-10 rounded-lg border border-border bg-background px-3" /></label>
          <label className="grid gap-1 text-sm font-bold md:col-span-2">{t("flagDescription")}<input name="description" maxLength={500} className="min-h-10 rounded-lg border border-border bg-background px-3" /></label>
          <FlagControls labels={flagLabels} />
          <div className="md:col-span-2"><Button type="submit" color="brand">{t("createFeatureFlag")}</Button></div>
        </form>
      </section>}

      <section className="space-y-4">
        {flags.map((flag) => <form action={saveFeatureFlag} key={flag.id} className="grid gap-3 rounded-2xl border border-border bg-card p-5 md:grid-cols-2">
          <input type="hidden" name="id" value={flag.id} />
          <input type="hidden" name="key" value={flag.key} />
          <div className="md:col-span-2"><p className="font-mono text-sm font-black">{flag.key}</p><p className="mt-1 text-xs text-muted-foreground">{statusLabel(flag.status)}</p></div>
          <label className="grid gap-1 text-sm font-bold">{t("flagName")}<input name="name" defaultValue={flag.name} required maxLength={120} readOnly={!canEdit} className="min-h-10 rounded-lg border border-border bg-background px-3 read-only:opacity-70" /></label>
          <label className="grid gap-1 text-sm font-bold">{t("flagDescription")}<input name="description" defaultValue={flag.description ?? ""} maxLength={500} readOnly={!canEdit} className="min-h-10 rounded-lg border border-border bg-background px-3 read-only:opacity-70" /></label>
          <FlagControls labels={flagLabels} status={flag.status} betaPercent={flag.betaPercent} variantAPercent={flag.variantAPercent} disabled={!canEdit} />
          {canEdit && <div className="md:col-span-2"><Button type="submit" variant="outline">{t("saveFeatureFlag")}</Button></div>}
        </form>)}
        {flags.length === 0 && <div className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">{t("noFeatureFlags")}</div>}
      </section>
    </div>
  );
}

function FlagControls({
  labels,
  status = "OFF",
  betaPercent = 0,
  variantAPercent = 50,
  disabled = false,
}: {
  labels: { status: string; off: string; on: string; beta: string; betaPercent: string; variantAPercent: string };
  status?: string;
  betaPercent?: number;
  variantAPercent?: number;
  disabled?: boolean;
}) {
  return <>
    <label className="grid gap-1 text-sm font-bold">{labels.status}<select name="status" defaultValue={status} disabled={disabled} className="min-h-10 rounded-lg border border-border bg-background px-3">
      <option value="OFF">{labels.off}</option><option value="ON">{labels.on}</option><option value="BETA">{labels.beta}</option>
    </select></label>
    <div className="grid grid-cols-2 gap-3">
      <label className="grid gap-1 text-sm font-bold">{labels.betaPercent}<input type="number" name="betaPercent" min={0} max={100} step={1} defaultValue={betaPercent} disabled={disabled} className="min-h-10 rounded-lg border border-border bg-background px-3" /></label>
      <label className="grid gap-1 text-sm font-bold">{labels.variantAPercent}<input type="number" name="variantAPercent" min={0} max={100} step={1} defaultValue={variantAPercent} disabled={disabled} className="min-h-10 rounded-lg border border-border bg-background px-3" /></label>
    </div>
  </>;
}
