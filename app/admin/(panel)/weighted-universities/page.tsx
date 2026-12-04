import { getLocale, getTranslations } from "next-intl/server";
import Image from "next/image";
import { Building2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { AdminSelectField } from "@/components/admin/AdminSelectField";
import { AdminListFilters } from "@/components/admin/AdminListFilters";
import { PageHeader } from "@/components/admin/PageHeader";
import { AdminModal } from "@/components/admin/AdminModal";
import { AdminValidatedForm } from "@/components/admin/AdminValidatedForm";
import { QuestionImagePicker } from "@/components/admin/QuestionImagePicker";
import { requireAdminUser } from "@/lib/admin";
import { getAdminMetadata } from "@/lib/seo";
import prisma from "@/lib/prisma";
import { WEIGHTED_UNIVERSITY_LOGO_MAX_BYTES } from "@/lib/weighted-university-logo";
import { deleteWeightedUniversityRule, saveWeightedUniversity, saveWeightedUniversityRule } from "@/actions/admin/weighted-universities";

export async function generateMetadata() { return getAdminMetadata("weightedUniversitiesTitle"); }

const labelClass = "grid min-w-0 gap-1.5 text-sm font-bold text-foreground";
const logoTypes = ["image/png", "image/jpeg", "image/webp"];
const weightKeys = ["highSchool", "qudurat", "tahsili", "step"] as const;
const trackKeys = { ALL: "allTracks", SCIENCE: "scienceTrack", GENERAL: "generalTrack", MEDICAL: "medicalTrack", ENGINEERING: "engineeringTrack" } as const;
const genderKeys = { ALL: "allApplicants", MALE: "maleStudents", FEMALE: "femaleStudents" } as const;
type Rule = { id: string; gender: string; track: string; highSchool: number; qudurat: number; tahsili: number; step: number; noteAr: string | null; noteEn: string | null };
type University = { id: string; nameAr: string; nameEn: string; logoMimeType: string | null; updatedAt: Date; isActive: boolean };
type Translate = (key: string) => string;

export default async function WeightedUniversitiesAdminPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  const [{ user, permissions }, t, locale, universities, { q = "", status = "all" }] = await Promise.all([
    requireAdminUser({ permission: "SETTINGS_VIEW" }),
    getTranslations("Admin"),
    getLocale(),
    prisma.weightedUniversity.findMany({ select: { id: true, nameAr: true, nameEn: true, logoMimeType: true, isActive: true, updatedAt: true, rules: { orderBy: [{ gender: "asc" }, { track: "asc" }] } }, orderBy: { nameAr: "asc" } }),
    searchParams,
  ]);
  const normalized = q.trim().toLocaleLowerCase().slice(0, 80);
  const filtered = universities.filter((university) => (!normalized || [university.nameAr, university.nameEn].some((name) => name.toLocaleLowerCase().includes(normalized))) && (status === "all" || (status === "active" ? university.isActive : !university.isActive)));
  const canEdit = user.isAdmin || permissions.can("SETTINGS_EDIT");
  return <div className="space-y-6">
    <PageHeader title={t("weightedUniversitiesTitle")} actions={canEdit && <AdminModal title={t("addWeightedUniversity")} size="lg" autoCloseOnSubmit={false} trigger={<Button color="brand"><Plus className="size-4" />{t("addWeightedUniversity")}</Button>}><AdminValidatedForm action={saveWeightedUniversity} className="grid gap-4" successMessage={t("weightedSavedSuccessfully")} failureMessage={t("weightedUniversitySaveFailed")} savingMessage={t("savingChanges")} resetOnSuccess><UniversityFields t={t} /><Button type="submit" color="brand">{t("save")}</Button></AdminValidatedForm></AdminModal>} />
    <AdminListFilters query={q} placeholder={t("searchUniversities")} filters={[{ name: "status", label: t("universityStatus"), value: status, options: [{ value: "all", label: t("all") }, { value: "active", label: t("active") }, { value: "inactive", label: t("inactive") }] }]} />
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {filtered.map((university) => {
        const name = locale === "en" ? university.nameEn : university.nameAr;
        return <article key={university.id} className="rounded-2xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center gap-3"><UniversityLogo src={university.logoMimeType ? `/api/weighted-universities/${university.id}/logo?v=${university.updatedAt.getTime()}` : null} label={name} /><div className="min-w-0 flex-1"><h2 className="truncate font-black">{name}</h2><p className="truncate text-xs text-muted-foreground">{locale === "en" ? university.nameAr : university.nameEn}</p></div><span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${university.isActive ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"}`}>{university.isActive ? t("active") : t("inactive")}</span></div>
          <p className="mt-4 text-sm text-muted-foreground">{t("weightedRuleCount", { count: university.rules.length })}</p>
          {canEdit && <div className="mt-4 flex flex-wrap items-center gap-2">
            <AdminModal title={t("editWeightedUniversity")} size="lg" autoCloseOnSubmit={false} trigger={<Button variant="outline" size="sm">{t("editWeightedUniversity")}</Button>}><AdminValidatedForm action={saveWeightedUniversity} className="grid gap-4" successMessage={t("weightedSavedSuccessfully")} failureMessage={t("weightedUniversitySaveFailed")} savingMessage={t("savingChanges")}><input type="hidden" name="id" value={university.id} /><UniversityFields t={t} university={university} /><Button type="submit" color="brand">{t("save")}</Button></AdminValidatedForm></AdminModal>
            <AdminModal title={t("addRule")} size="lg" autoCloseOnSubmit={false} trigger={<Button variant="outline" size="sm"><Plus className="size-4" />{t("addRule")}</Button>}><RuleEditor universityId={university.id} t={t} /></AdminModal>
          </div>}
          <div className="mt-4 grid gap-2">{university.rules.map((rule) => {
            const gender = genderKeys[rule.gender as keyof typeof genderKeys] ?? "allApplicants";
            const track = trackKeys[rule.track as keyof typeof trackKeys] ?? "allTracks";
            const note = locale === "en" ? rule.noteEn || rule.noteAr : rule.noteAr || rule.noteEn;
            return <div key={rule.id} className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-border bg-background p-3"><div className="min-w-0 flex-1"><p className="text-sm font-bold">{t(gender)} · {t(track)}</p><p className="mt-1 text-xs leading-5 text-muted-foreground">{weightKeys.map((key) => `${t(key)} ${rule[key]}%`).join(" · ")}</p>{note && <p className="mt-2 text-xs leading-5 text-muted-foreground">{t("ruleNote")}: {note}</p>}</div>{canEdit && <AdminModal title={t("editRule")} size="lg" autoCloseOnSubmit={false} trigger={<Button variant="ghost" size="sm">{t("editLabel")}</Button>}><RuleEditor rule={rule} universityId={university.id} t={t} /></AdminModal>}</div>;
          })}{!university.rules.length && <p className="rounded-xl border border-dashed border-border p-4 text-center text-sm text-muted-foreground">{t("weightedNoRules")}</p>}</div>
        </article>;
      })}
      {filtered.length === 0 && <p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">{t("weightedNoUniversities")}</p>}
    </div>
  </div>;
}

function UniversityLogo({ src, label }: { src: string | null; label: string }) {
  return src
    ? <Image src={src} alt={label} width={48} height={48} unoptimized className="size-12 shrink-0 rounded-xl border border-border bg-white object-contain p-1" />
    : <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand"><Building2 className="size-5" /></span>;
}

function UniversityFields({ t, university }: { t: Translate; university?: University }) {
  const currentSrc = university?.logoMimeType ? `/api/weighted-universities/${university.id}/logo?v=${university.updatedAt.getTime()}` : null;
  return <div className="grid gap-4 sm:grid-cols-2">
    <label className={labelClass}>{t("universityNameAr")}<Input required maxLength={120} name="nameAr" defaultValue={university?.nameAr} /></label>
    <label className={labelClass}>{t("universityNameEn")}<Input required maxLength={120} name="nameEn" defaultValue={university?.nameEn} dir="ltr" /></label>
    <div className="sm:col-span-2"><QuestionImagePicker name="logoFile" label={t("universityLogo")} hint={t("universityLogoHint")} currentFileName={currentSrc ? t("currentUniversityLogo") : null} currentSrc={currentSrc} replaceLabel={t("replaceUniversityLogo")} removeLabel={t("cancelLogoSelection")} allowRemove={false} required={!university} maxBytes={WEIGHTED_UNIVERSITY_LOGO_MAX_BYTES} acceptedTypes={logoTypes} errors={{ invalid: t("universityLogoInvalid"), tooLarge: t("universityLogoTooLarge") }} /></div>
    {university && <AdminSelectField name="isActive" label={t("universityStatus")} defaultValue={university.isActive ? "true" : "false"} options={[{ value: "true", label: t("active") }, { value: "false", label: t("inactive") }]} />}
  </div>;
}

function RuleEditor({ rule, universityId, t }: { rule?: Rule; universityId: string; t: Translate }) {
  return <AdminValidatedForm action={saveWeightedUniversityRule} className="grid gap-4 sm:grid-cols-2" successMessage={t("weightedSavedSuccessfully")} failureMessage={t("weightedRuleSaveFailed")} savingMessage={t("savingChanges")}>
    {rule && <input type="hidden" name="id" value={rule.id} />}<input type="hidden" name="universityId" value={universityId} />
    <AdminSelectField name="gender" label={t("studentGender")} defaultValue={rule?.gender ?? "MALE"} options={Object.entries(genderKeys).map(([value, key]) => ({ value, label: t(key) }))} />
    <AdminSelectField name="track" label={t("admissionTrack")} defaultValue={rule?.track ?? "ALL"} options={Object.entries(trackKeys).map(([value, key]) => ({ value, label: t(key) }))} />
    <div className="sm:col-span-2"><p className="text-sm font-black">{t("admissionCriteria")}</p><p className="mt-1 text-xs text-muted-foreground">{t("weightedRuleHint")}</p></div>
    {weightKeys.map((key) => <label key={key} className={labelClass}>{t(key)} (%)<Input type="number" name={key} min={0} max={100} step="0.01" required inputMode="decimal" dir="ltr" defaultValue={rule?.[key] ?? (key === "highSchool" ? 30 : key === "qudurat" ? 30 : key === "tahsili" ? 40 : 0)} /></label>)}
    <label className={labelClass}>{t("ruleNoteAr")}<Textarea name="noteAr" maxLength={2000} rows={3} defaultValue={rule?.noteAr ?? ""} /></label>
    <label className={labelClass}>{t("ruleNoteEn")}<Textarea name="noteEn" maxLength={2000} rows={3} dir="ltr" defaultValue={rule?.noteEn ?? ""} /></label>
    <div className="flex flex-wrap items-center gap-2 sm:col-span-2"><Button type="submit" color="brand">{rule ? t("saveRule") : t("addRule")}</Button>{rule && <button type="submit" formAction={deleteWeightedUniversityRule} formNoValidate name="id" value={rule.id} className="inline-flex h-9 items-center gap-2 rounded-xl border border-destructive/30 px-3 text-xs font-bold text-destructive hover:bg-destructive/5"><Trash2 className="size-3.5" />{t("deleteRule")}</button>}</div>
  </AdminValidatedForm>;
}
