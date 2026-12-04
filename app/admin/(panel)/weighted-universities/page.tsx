import { getTranslations } from "next-intl/server";
import Image from "next/image";
import { Building2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/Input";
import { AdminSelectField } from "@/components/admin/AdminSelectField";
import { AdminListFilters } from "@/components/admin/AdminListFilters";
import { PageHeader } from "@/components/admin/PageHeader";
import { AdminModal } from "@/components/admin/AdminModal";
import { AdminValidatedForm } from "@/components/admin/AdminValidatedForm";
import { requireAdminUser } from "@/lib/admin";
import { getAdminMetadata } from "@/lib/seo";
import prisma from "@/lib/prisma";
import { deleteWeightedUniversityRule, saveWeightedUniversity, saveWeightedUniversityRule } from "@/actions/admin/weighted-universities";

export async function generateMetadata() { return getAdminMetadata("weightedUniversitiesTitle"); }

const labelClass = "grid min-w-0 gap-1.5 text-xs font-bold text-muted-foreground";

export default async function WeightedUniversitiesAdminPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  const [{ user, permissions }, t, universities, { q = "", status = "all" }] = await Promise.all([
    requireAdminUser({ permission: "SETTINGS_VIEW" }),
    getTranslations("Admin"),
    prisma.weightedUniversity.findMany({ select: { id: true, nameAr: true, nameEn: true, logoMimeType: true, isActive: true, updatedAt: true, rules: { orderBy: [{ gender: "asc" }, { track: "asc" }] } }, orderBy: { nameAr: "asc" } }),
    searchParams,
  ]);
  const normalized = q.trim().toLocaleLowerCase().slice(0, 80);
  const filtered = universities.filter((university) => (!normalized || [university.nameAr, university.nameEn].some((name) => name.toLocaleLowerCase().includes(normalized))) && (status === "all" || (status === "active" ? university.isActive : !university.isActive)));
  const canEdit = user.isAdmin || permissions.can("SETTINGS_EDIT");
  return <div className="space-y-6">
    <PageHeader title={t("weightedUniversitiesTitle")} />
    <p className="max-w-4xl text-sm leading-7 text-muted-foreground">{t("weightedUniversitiesDescription")}</p>
    {canEdit && <AdminModal title={t("addWeightedUniversity")} size="lg" autoCloseOnSubmit={false} trigger={<Button color="brand"><Plus className="size-4"/>{t("addWeightedUniversity")}</Button>}><AdminValidatedForm action={saveWeightedUniversity} className="grid gap-4" successMessage={t("weightedSavedSuccessfully")} failureMessage={t("weightedSaveFailed")} savingMessage={t("savingChanges")} resetOnSuccess><UniversityFields t={t}/><Button type="submit" color="brand">{t("save")}</Button></AdminValidatedForm></AdminModal>}
    <AdminListFilters query={q} placeholder={t("searchUniversities")} filters={[{ name: "status", label: t("universityStatus"), value: status, options: [{value:"all",label:t("all")},{value:"active",label:t("active")},{value:"inactive",label:t("inactive")}] }]} />
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {filtered.map((university) => <article key={university.id} className="rounded-2xl border border-border bg-card p-5 shadow-sm">
        <div className="flex items-center gap-3"><UniversityLogo src={university.logoMimeType ? `/api/weighted-universities/${university.id}/logo?v=${university.updatedAt.getTime()}` : null} label={university.nameAr}/><div className="min-w-0 flex-1"><h2 className="truncate font-black">{university.nameAr}</h2><p className="truncate text-xs text-muted-foreground">{university.nameEn}</p></div><span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${university.isActive ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"}`}>{university.isActive ? t("active") : t("inactive")}</span></div>
        <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground"><span>{university.rules.length} {t("weightedRules")}</span></div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
        {canEdit && <AdminModal title={t("editWeightedUniversity")} size="lg" autoCloseOnSubmit={false} trigger={<Button variant="outline" size="sm">{t("editWeightedUniversity")}</Button>}><AdminValidatedForm action={saveWeightedUniversity} className="grid gap-4" successMessage={t("weightedSavedSuccessfully")} failureMessage={t("weightedSaveFailed")} savingMessage={t("savingChanges")}><input type="hidden" name="id" value={university.id}/><UniversityFields t={t} university={university}/><Button type="submit" color="brand">{t("save")}</Button></AdminValidatedForm></AdminModal>}
        {canEdit && <AdminModal title={t("addRule")} size="lg" autoCloseOnSubmit={false} trigger={<Button variant="outline" size="sm"><Plus className="size-4"/>{t("addRule")}</Button>}><RuleEditor universityId={university.id} canEdit t={t}/></AdminModal>}</div>
        <div className="mt-4 grid gap-2">{university.rules.map(rule=><div key={rule.id} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background p-3"><div className="min-w-0"><p className="text-sm font-bold">{t(rule.gender === "MALE" ? "maleStudents" : rule.gender === "FEMALE" ? "femaleStudents" : "allStudents")} · {t(rule.track === "SCIENCE" ? "scienceTrack" : rule.track === "GENERAL" ? "generalTrack" : rule.track === "MEDICAL" ? "medicalTrack" : rule.track === "ENGINEERING" ? "engineeringTrack" : "allTracks")}</p><p className="mt-1 text-xs text-muted-foreground">{t("highSchool")} {rule.highSchool}% · {t("qudurat")} {rule.qudurat}% · {t("tahsili")} {rule.tahsili}% · {t("step")} {rule.step}%</p></div>{canEdit&&<AdminModal title={t("saveRule")} size="lg" autoCloseOnSubmit={false} trigger={<Button variant="ghost" size="sm">{t("editLabel")}</Button>}><RuleEditor rule={rule} universityId={university.id} canEdit t={t}/></AdminModal>}</div>)}{!university.rules.length&&<p className="rounded-xl border border-dashed border-border p-4 text-center text-sm text-muted-foreground">{t("weightedNoRules")}</p>}</div>
      </article>)}
      {filtered.length===0&&<p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">{t("weightedNoUniversities")}</p>}
    </div>
  </div>;
}

function UniversityLogo({ src, label }: { src: string | null; label: string }) {
  return src
    ? <Image src={src} alt={label} width={48} height={48} unoptimized className="size-12 shrink-0 rounded-xl border border-border bg-white object-contain p-1" />
    : <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand"><Building2 className="size-5" /></span>;
}

function UniversityFields({ t, university }: { t: (key: string) => string; university?: { id: string; nameAr: string; nameEn: string; logoMimeType: string | null; updatedAt: Date; isActive: boolean } }) {
  return <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
    <label className={labelClass}>{t("universityNameAr")}<Input required maxLength={120} name="nameAr" defaultValue={university?.nameAr}/></label>
    <label className={labelClass}>{t("universityNameEn")}<Input required maxLength={120} name="nameEn" defaultValue={university?.nameEn}/></label>
    <label className={labelClass}>{t("universityLogo")}<span className="font-normal">{t("universityLogoHint")}</span><Input type="file" name="logoFile" accept="image/png,image/jpeg,image/webp" required={!university?.logoMimeType} className="h-auto min-w-0 py-2 text-xs file:me-3 file:rounded-lg file:border-0 file:bg-brand/10 file:px-3 file:py-2 file:font-bold file:text-brand"/>{university?.logoMimeType && <Image src={`/api/weighted-universities/${university.id}/logo?v=${university.updatedAt.getTime()}`} alt={university.nameAr} width={48} height={48} unoptimized className="mt-1 size-12 rounded-xl border border-border bg-white object-contain p-1"/>}</label>
    {university && <AdminSelectField name="isActive" label={t("universityStatus")} defaultValue={university.isActive ? "true" : "false"} options={[{value:"true",label:t("active")},{value:"false",label:t("inactive")}]}/>}
  </div>;
}

function RuleEditor({ rule, universityId, canEdit, t }: { rule?: { id: string; gender: string; track: string; highSchool: number; qudurat: number; tahsili: number; step: number; noteAr: string | null; noteEn: string | null }; universityId: string; canEdit: boolean; t: (key: string) => string }) {
  return <AdminValidatedForm action={saveWeightedUniversityRule} className="grid gap-3 rounded-xl border border-border bg-background p-3 sm:grid-cols-2 lg:grid-cols-4" successMessage={t("weightedSavedSuccessfully")} failureMessage={t("weightedSaveFailed")} savingMessage={t("savingChanges")}>
    {rule && <input type="hidden" name="id" value={rule.id}/>}<input type="hidden" name="universityId" value={universityId}/>
    <AdminSelectField name="gender" label={t("studentGender")} defaultValue={rule?.gender === "FEMALE" ? "FEMALE" : "MALE"} disabled={!canEdit} options={[{value:"MALE",label:t("maleStudents")},{value:"FEMALE",label:t("femaleStudents")}]}/>
    <AdminSelectField name="track" label={t("admissionTrack")} defaultValue={rule?.track ?? "ALL"} disabled={!canEdit} options={[{value:"ALL",label:t("allTracks")},{value:"SCIENCE",label:t("scienceTrack")},{value:"GENERAL",label:t("generalTrack")},{value:"MEDICAL",label:t("medicalTrack")},{value:"ENGINEERING",label:t("engineeringTrack")}]}/>
    {(["highSchool", "qudurat", "tahsili", "step"] as const).map((key) => <label key={key} className={labelClass}>{t(key)} %<Input type="number" name={key} min={0} max={100} step="0.1" defaultValue={rule?.[key] ?? (key === "highSchool" ? 30 : key === "qudurat" ? 30 : key === "tahsili" ? 40 : 0)} disabled={!canEdit}/></label>)}
    <label className={`${labelClass} sm:col-span-2`}>{t("ruleNoteAr")}<Input name="noteAr" maxLength={2000} defaultValue={rule?.noteAr ?? ""} disabled={!canEdit}/></label>
    <label className={`${labelClass} sm:col-span-2`}>{t("ruleNoteEn")}<Input name="noteEn" maxLength={2000} defaultValue={rule?.noteEn ?? ""} disabled={!canEdit}/></label>
    {canEdit && <div className="flex items-center gap-2 sm:col-span-2 lg:col-span-4"><Button type="submit" color="brand">{rule ? t("saveRule") : t("addRule")}</Button>{rule && <button formAction={deleteWeightedUniversityRule} formNoValidate name="id" value={rule.id} className="inline-flex h-9 items-center gap-2 rounded-xl border border-destructive/30 px-3 text-xs font-bold text-destructive hover:bg-destructive/5"><Trash2 className="size-3.5"/>{t("deleteRule")}</button>}</div>}
  </AdminValidatedForm>;
}
