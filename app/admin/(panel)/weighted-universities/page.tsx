import { getTranslations } from "next-intl/server";
import Image from "next/image";
import { Building2, ExternalLink, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/admin/PageHeader";
import { AdminModal } from "@/components/admin/AdminModal";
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
    {canEdit && <AdminModal title={t("addWeightedUniversity")} size="lg" trigger={<Button color="brand"><Plus className="size-4"/>{t("addWeightedUniversity")}</Button>}><form action={saveWeightedUniversity} className="grid gap-4"><UniversityFields t={t}/><Button type="submit" color="brand">{t("save")}</Button></form></AdminModal>}
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {universities.map((university) => <article key={university.id} className="rounded-2xl border border-border bg-card p-5 shadow-sm">
        <div className="flex items-center gap-3"><UniversityLogo src={university.logoMimeType ? `/api/weighted-universities/${university.id}/logo?v=${university.updatedAt.getTime()}` : null} label={university.nameAr}/><div className="min-w-0 flex-1"><h2 className="truncate font-black">{university.nameAr}</h2><p className="truncate text-xs text-muted-foreground">{university.nameEn}</p></div><span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${university.isActive ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"}`}>{university.isActive ? t("active") : t("inactive")}</span></div>
        <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground"><span>{t("academicYear")}: {university.academicYear}</span><span>{university.rules.length} {t("weightedRules")}</span></div>
        <div className="mt-4 flex flex-wrap items-center gap-2"><a href={university.sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center gap-2 rounded-xl border border-border px-3 text-xs font-bold hover:text-brand"><ExternalLink className="size-3.5"/>{t("weightedSourceLink")}</a>
        {canEdit && <AdminModal title={t("save")} size="lg" trigger={<Button variant="outline" size="sm">تعديل الجامعة</Button>}><form action={saveWeightedUniversity} className="grid gap-4"><input type="hidden" name="id" value={university.id}/><UniversityFields t={t} university={university}/><Button type="submit" color="brand">{t("save")}</Button></form></AdminModal>}
        {canEdit && <AdminModal title={t("addRule")} size="lg" trigger={<Button variant="outline" size="sm"><Plus className="size-4"/>{t("addRule")}</Button>}><RuleEditor universityId={university.id} canEdit t={t}/></AdminModal>}</div>
        <div className="mt-4 grid gap-2">{university.rules.map(rule=><div key={rule.id} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background p-3"><div className="min-w-0"><p className="text-sm font-bold">{t(rule.gender === "MALE" ? "maleStudents" : rule.gender === "FEMALE" ? "femaleStudents" : "allStudents")} · {t(rule.track === "SCIENCE" ? "scienceTrack" : rule.track === "GENERAL" ? "generalTrack" : rule.track === "MEDICAL" ? "medicalTrack" : rule.track === "ENGINEERING" ? "engineeringTrack" : "allTracks")}</p><p className="mt-1 text-xs text-muted-foreground">ثانوي {rule.highSchool}% · قدرات {rule.qudurat}% · تحصيلي {rule.tahsili}% · STEP {rule.step}%</p></div>{canEdit&&<AdminModal title={t("saveRule")} size="lg" trigger={<Button variant="ghost" size="sm">تعديل</Button>}><RuleEditor rule={rule} universityId={university.id} canEdit t={t}/></AdminModal>}</div>)}{!university.rules.length&&<p className="rounded-xl border border-dashed border-border p-4 text-center text-sm text-muted-foreground">{t("weightedNoRules")}</p>}</div>
      </article>)}
      {universities.length===0&&<p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">لا توجد جامعات بعد.</p>}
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
