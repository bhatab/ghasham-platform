import type { ReactNode } from "react";
import { Plus } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { createCurriculum, deleteCurriculum, updateCurriculum, updateCurriculumContentOptions } from "@/actions/admin/curricula";
import { AdminModal } from "@/components/admin/AdminModal";
import { AdminSortableRow } from "@/components/admin/AdminSortableRow";
import { AdminToggleField } from "@/components/admin/AdminToggleField";
import { CurriculumIdentityFields, type CurriculumSubject } from "@/components/admin/CurriculumIdentityFields";
import { HoldToConfirmButton } from "@/components/admin/HoldToConfirmButton";
import { PageHeader } from "@/components/admin/PageHeader";
import { PermissionGuard } from "@/components/admin/PermissionGuard";
import { Button } from "@/components/ui/button";
import { requireAdminCourseAccess } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { getAdminMetadata } from "@/lib/seo";

const SUBJECTS = ["math", "physics", "chemistry", "biology"] as const;

export async function generateMetadata() { return getAdminMetadata("curriculaTitle"); }

export default async function CourseCurriculaPage({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  await requireAdminCourseAccess(courseId, { permission: "COURSES_VIEW" });
  const [t, course, curricula] = await Promise.all([
    getTranslations("Admin"),
    prisma.availableCourses.findUnique({ where: { id: courseId }, select: { id: true } }),
    prisma.curriculum.findMany({
      where: { courseId },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }, { subject: "asc" }],
      select: { id: true, groupId: true, groupName: true, name: true, subject: true, isUnified: true, sortOrder: true, isVisible: true, hasLessons: true, hasExplanations: true, hasBooks: true, hasOnlineTests: true },
      take: 400,
    }),
  ]);
  if (!course) notFound();

  type Member = (typeof curricula)[number];
  type Group = { key: string; representative: Member; members: Member[] };
  const groups: Group[] = [];
  const byKey = new Map<string, Group>();
  for (const item of curricula) {
    const key = item.isUnified ? item.groupId : item.id;
    let group = byKey.get(key);
    if (!group) {
      group = { key, representative: item, members: [] };
      byKey.set(key, group);
      groups.push(group);
    }
    group.members.push(item);
  }
  const order = new Map(SUBJECTS.map((subject, index) => [subject, index]));
  groups.forEach((group) => group.members.sort((a, b) => (order.get(a.subject) ?? 99) - (order.get(b.subject) ?? 99)));

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("manageCurricula")}
        actions={<PermissionGuard permission="COURSES_EDIT"><CurriculumModal title={t("addCurriculum")} trigger={<Button color="brand"><Plus className="size-4" />{t("addCurriculum")}</Button>} action={createCurriculum} courseId={course.id} t={t} /></PermissionGuard>}
      />

      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="divide-y divide-border">
          {groups.map((group) => {
            const names = Object.fromEntries(group.members.map((member) => [member.subject, member.name])) as Partial<Record<CurriculumSubject, string>>;
            const selected = group.members.map((member) => member.subject as CurriculumSubject);
            const baseName = group.representative.groupName ?? group.representative.name;
            const content = group.representative;
            return (
              <AdminSortableRow key={group.key} kind="curriculum" itemId={group.representative.id} contextId={course.id} handleLabel={t("dragToReorder")} className="p-4 sm:p-5">
                <article className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-base font-black text-foreground">{baseName}</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {group.members.map((member) => <span key={member.id} className="rounded-lg bg-muted/55 px-2.5 py-1 text-xs font-bold text-muted-foreground">{t(member.subject)}</span>)}
                    </div>
                    <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] font-black">
                      <FeatureBadge enabled={content.isVisible} label={t("curriculumVisibleFeature")} />
                      <FeatureBadge enabled={content.hasLessons} label={t("curriculumLessonsFeature")} />
                      <FeatureBadge enabled={content.hasExplanations} label={t("curriculumExplanationsFeature")} />
                      <FeatureBadge enabled={content.hasBooks} label={t("curriculumBooksFeature")} />
                      <FeatureBadge enabled={content.hasOnlineTests} label={t("curriculumTestsFeature")} />
                    </div>
                  </div>
                  <PermissionGuard permission="COURSES_EDIT">
                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      <CurriculumModal title={t("editCurriculumIdentity")} trigger={<Button variant="ghost" size="sm">{t("editLabel")}</Button>} action={updateCurriculum} courseId={course.id} t={t} curriculum={{ id: group.representative.id, subjects: selected, name: baseName, names }} />
                      <ContentOptionsModal t={t} curriculumId={group.representative.id} content={content} />
                      <AdminModal title={t("deleteCurriculum")} size="md" trigger={<Button variant="ghost" color="destructive" size="sm">{t("delete")}</Button>}>
                        <form action={deleteCurriculum} className="grid gap-4"><input type="hidden" name="curriculumId" value={group.representative.id} /><p className="text-sm leading-6 text-muted-foreground">{t("deleteCurriculumGroupWarning")}</p><HoldToConfirmButton label={t("holdToDelete")} holdingLabel={t("keepHolding")} showIcon={false} /></form>
                      </AdminModal>
                    </div>
                  </PermissionGuard>
                </article>
              </AdminSortableRow>
            );
          })}
          {groups.length === 0 && <p className="p-12 text-center text-sm font-bold text-muted-foreground">{t("noCurricula")}</p>}
        </div>
      </div>
    </div>
  );
}

type Translator = Awaited<ReturnType<typeof getTranslations>>;
type CurriculumData = { id: string; subjects: CurriculumSubject[]; name: string; names: Partial<Record<CurriculumSubject, string>> };

function CurriculumModal({ title, trigger, action, courseId, t, curriculum }: { title: string; trigger: ReactNode; action: (data: FormData) => Promise<void>; courseId: string; t: Translator; curriculum?: CurriculumData }) {
  const subjectOptions = SUBJECTS.map((subject) => ({ value: subject, label: t(subject) }));
  return (
    <AdminModal title={title} size="lg" trigger={trigger}>
      <form action={action} className="grid gap-5">
        <input type="hidden" name="courseId" value={courseId} />
        {curriculum && <input type="hidden" name="curriculumId" value={curriculum.id} />}
        <CurriculumIdentityFields subjects={subjectOptions} defaultSelected={curriculum?.subjects} defaultName={curriculum?.name} defaultNames={curriculum?.names} lockDefault={false} subjectLabel={t("linkedSubjects")} selectAllLabel={t("selectAllSubjects")} nameLabel={t("curriculumName")} customNameLabel={t("customSubjectName")} customNameHint={t("customSubjectNameHint")} />
        <Button type="submit" color="brand" className="w-fit">{curriculum ? t("saveChanges") : t("addCurriculum")}</Button>
      </form>
    </AdminModal>
  );
}

function ContentOptionsModal({ t, curriculumId, content }: { t: Translator; curriculumId: string; content: { isVisible: boolean; hasLessons: boolean; hasExplanations: boolean; hasBooks: boolean; hasOnlineTests: boolean } }) {
  const options = [
    ["isVisible", t("curriculumVisibleFeature"), content.isVisible],
    ["hasLessons", t("curriculumLessonsFeature"), content.hasLessons],
    ["hasExplanations", t("curriculumExplanationsFeature"), content.hasExplanations],
    ["hasBooks", t("curriculumBooksFeature"), content.hasBooks],
    ["hasOnlineTests", t("curriculumTestsFeature"), content.hasOnlineTests],
  ] as const;
  return <AdminModal title={t("curriculumContentSettings")} size="md" trigger={<Button variant="ghost" size="sm">{t("contentSettings")}</Button>}>
    <form action={updateCurriculumContentOptions} className="grid gap-4">
      <input type="hidden" name="curriculumId" value={curriculumId} />
      <div className="grid gap-2">
        {options.map(([name, label, checked]) => <AdminToggleField key={name} name={name} label={label} defaultChecked={checked} />)}
      </div>
      <Button type="submit" color="brand">{t("saveChanges")}</Button>
    </form>
  </AdminModal>;
}

function FeatureBadge({ enabled, label }: { enabled: boolean; label: string }) {
  return <span className={`rounded-full px-2.5 py-1 ${enabled ? "bg-success/10 text-success" : "bg-muted text-muted-foreground line-through"}`}>{label}</span>;
}
