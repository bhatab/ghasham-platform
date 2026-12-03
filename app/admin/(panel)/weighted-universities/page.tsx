import { getTranslations } from "next-intl/server";
import Image from "next/image";
import { Building2, ExternalLink, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/admin/PageHeader";
import { requireAdminUser } from "@/lib/admin";
import { getAdminMetadata } from "@/lib/seo";
import prisma from "@/lib/prisma";
import { deleteWeightedUniversityRule, saveWeightedUniversity, saveWeightedUniversityRule } from "@/actions/admin/weighted-universities";

export async function generateMetadata() { return getAdminMetadata("weightedUniversitiesTitle"); }

const fieldClass = "h-10 min-w-0 rounded-xl border border-border bg-background px-3 text-sm font-semibold text-foreground outline-none focus:border-brand";
const labelClass = "grid min-w-0 gap-1.5 text-xs font-bold text-muted-foreground";

export default async function WeightedUniversitiesAdminPage() {
  const [{ user, permissions }, t, universities] = await Promise.all([
    requireAdminUser({ permission: "SETTINGS_VIEW" }),
    getTranslations("Admin"),
    prisma.weightedUniversity.findMany({ select: { id: true, nameAr: true, nameEn: true, logoMimeType: true, academicYear: true, sourceUrl: true, isActive: true, updatedAt: true, rules: { orderBy: [{ gender: "asc" }, { track: "asc" }] } }, orderBy: { nameAr: "asc" } }),
  ]);
  const canEdit = user.isAdmin || permissions.can("SETTINGS_EDIT");
  return <div className="space-y-6">
    <PageHeader title={t("weightedUniversitiesTitle")} />
    <p className="max-w-4xl text-sm leading-7 text-muted-foreground">{t("weightedUniversitiesDescription")}</p>
    {canEdit && <form action={saveWeightedUniversity} className="grid gap-4 rounded-2xl border border-border bg-card p-5">
      <h2 className="flex items-center gap-2 font-black"><Plus className="size-4 text-brand"/>{t("addWeightedUniversity")}</h2>
      <UniversityFields t={t} />
      <Button type="submit" color="brand">{t("save")}</Button>
    </form>}
    <div className="grid gap-5">
      {universities.map((university) => <section key={university.id} className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
        <header className="flex items-center gap-3 border-b border-border p-4 sm:p-5">
          <UniversityLogo src={university.logoMimeType ? `/api/weighted-universities/${university.id}/logo?v=${university.updatedAt.getTime()}` : null} label={university.nameAr} />
          <div className="min-w-0 flex-1"><h2 className="font-black">{university.nameAr}</h2><p className="text-xs text-muted-foreground">{university.nameEn} · {university.academicYear}</p></div>
          <a href={university.sourceUrl} target="_blank" rel="noopener noreferrer" aria-label={t("weightedSourceLink")} className="grid size-9 place-items-center rounded-xl border border-border text-muted-foreground hover:text-brand"><ExternalLink className="size-4"/></a>
        </header>
        {canEdit && <form action={saveWeightedUniversity} className="grid gap-3 border-b border-border bg-muted/10 p-4 sm:p-5">
          <input type="hidden" name="id" value={university.id}/><UniversityFields t={t} university={university}/>
          <Button type="submit" variant="outline" className="justify-self-start">{t("save")}</Button>
        </form>}
        <div className="grid gap-3 p-4 sm:p-5">
          <h3 className="text-sm font-black">{t("weightedRules")}</h3>
          {university.rules.map((rule) => <RuleEditor key={rule.id} rule={rule} universityId={university.id} canEdit={canEdit} t={t}/>) }
          {canEdit && <RuleEditor universityId={university.id} canEdit t={t}/>}
          {!university.rules.length && <p className="text-sm text-muted-foreground">{t("weightedNoRules")}</p>}
        </div>
      </section>)}
    </div>
  </div>;
}

function UniversityLogo({ src, label }: { src: string | null; label: string }) {
  return src
    ? <Image src={src} alt={label} width={48} height={48} unoptimized className="size-12 shrink-0 rounded-xl border border-border bg-white object-contain p-1" />
    : <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand"><Building2 className="size-5" /></span>;
}

function UniversityFields({ t, university }: { t: (key: string) => string; university?: { id: string; nameAr: string; nameEn: string; logoMimeType: string | null; updatedAt: Date; academicYear: string; sourceUrl: string; isActive: boolean } }) {
  return <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
    <label className={labelClass}>{t("universityNameAr")}<input required maxLength={120} name="nameAr" defaultValue={university?.nameAr} className={fieldClass}/></label>
    <label className={labelClass}>{t("universityNameEn")}<input required maxLength={120} name="nameEn" defaultValue={university?.nameEn} className={fieldClass}/></label>
    <label className={labelClass}>{t("universityLogo")}<input type="file" name="logoFile" accept="image/png,image/jpeg,image/webp" required={!university?.logoMimeType} className="min-w-0 text-xs file:me-3 file:rounded-lg file:border-0 file:bg-brand/10 file:px-3 file:py-2 file:font-bold file:text-brand"/><span className="text-[11px] font-medium text-muted-foreground">{t("universityLogoHint")}</span>{university?.logoMimeType && <Image src={`/api/weighted-universities/${university.id}/logo?v=${university.updatedAt.getTime()}`} alt={university.nameAr} width={48} height={48} unoptimized className="mt-1 size-12 rounded-xl border border-border bg-white object-contain p-1"/>}</label>
    <label className={labelClass}>{t("academicYear")}<input required maxLength={40} name="academicYear" defaultValue={university?.academicYear} placeholder="1448–1449 هـ" className={fieldClass}/></label>
    <label className={`${labelClass} sm:col-span-2`}>{t("officialSourceUrl")}<input required type="url" name="sourceUrl" defaultValue={university?.sourceUrl} placeholder="https://admission.example.edu.sa" className={fieldClass}/></label>
    {university && <label className={labelClass}>{t("universityStatus")}<select name="isActive" defaultValue={university.isActive ? "true" : "false"} className={fieldClass}><option value="true">{t("active")}</option><option value="false">{t("inactive")}</option></select></label>}
  </div>;
}

function RuleEditor({ rule, universityId, canEdit, t }: { rule?: { id: string; gender: string; track: string; highSchool: number; qudurat: number; tahsili: number; step: number; noteAr: string | null; noteEn: string | null }; universityId: string; canEdit: boolean; t: (key: string) => string }) {
  return <form action={saveWeightedUniversityRule} className="grid gap-3 rounded-xl border border-border bg-background p-3 sm:grid-cols-2 lg:grid-cols-4">
    {rule && <input type="hidden" name="id" value={rule.id}/>}<input type="hidden" name="universityId" value={universityId}/>
    <label className={labelClass}>{t("studentGender")}<select name="gender" defaultValue={rule?.gender ?? "ALL"} disabled={!canEdit} className={fieldClass}><option value="ALL">{t("allStudents")}</option><option value="MALE">{t("maleStudents")}</option><option value="FEMALE">{t("femaleStudents")}</option></select></label>
    <label className={labelClass}>{t("admissionTrack")}<select name="track" defaultValue={rule?.track ?? "ALL"} disabled={!canEdit} className={fieldClass}><option value="ALL">{t("allTracks")}</option><option value="SCIENCE">{t("scienceTrack")}</option><option value="GENERAL">{t("generalTrack")}</option><option value="MEDICAL">{t("medicalTrack")}</option><option value="ENGINEERING">{t("engineeringTrack")}</option></select></label>
    {(["highSchool", "qudurat", "tahsili", "step"] as const).map((key) => <label key={key} className={labelClass}>{t(key)} %<input type="number" name={key} min={0} max={100} step="0.1" defaultValue={rule?.[key] ?? (key === "highSchool" ? 30 : key === "qudurat" ? 30 : key === "tahsili" ? 40 : 0)} disabled={!canEdit} className={fieldClass}/></label>)}
    <label className={`${labelClass} sm:col-span-2`}>{t("ruleNoteAr")}<input name="noteAr" maxLength={2000} defaultValue={rule?.noteAr ?? ""} disabled={!canEdit} className={fieldClass}/></label>
    <label className={`${labelClass} sm:col-span-2`}>{t("ruleNoteEn")}<input name="noteEn" maxLength={2000} defaultValue={rule?.noteEn ?? ""} disabled={!canEdit} className={fieldClass}/></label>
    {canEdit && <div className="flex items-center gap-2 sm:col-span-2 lg:col-span-4"><Button type="submit" color="brand">{rule ? t("saveRule") : t("addRule")}</Button>{rule && <button formAction={deleteWeightedUniversityRule} formNoValidate name="id" value={rule.id} className="inline-flex h-9 items-center gap-2 rounded-xl border border-destructive/30 px-3 text-xs font-bold text-destructive hover:bg-destructive/5"><Trash2 className="size-3.5"/>{t("deleteRule")}</button>}</div>}
  </form>;
}
