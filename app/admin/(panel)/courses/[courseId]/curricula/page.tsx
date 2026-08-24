import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, Atom, Beaker, Calculator, ChevronLeft, FileQuestion, FlaskConical, Layers3, ListTree, Pencil, Plus, Sparkles, Trash2 } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { createCurriculum, deleteCurriculum, moveCurriculum, updateCurriculum } from "@/actions/admin/curricula";
import type { BookSubject } from "@/app/generated/prisma/enums";
import { AdminModal } from "@/components/admin/AdminModal";
import { CurriculumScopeFields } from "@/components/admin/CurriculumScopeFields";
import { HoldToConfirmButton } from "@/components/admin/HoldToConfirmButton";
import { PageHeader } from "@/components/admin/PageHeader";
import { PermissionGuard } from "@/components/admin/PermissionGuard";
import { Button } from "@/components/ui/Button";
import { requireAdminCourseAccess } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { getAdminMetadata } from "@/lib/seo";

const SUBJECTS = [
  { key: "math", icon: Calculator, color: "text-math bg-math/10" },
  { key: "physics", icon: Atom, color: "text-physics bg-physics/10" },
  { key: "chemistry", icon: Beaker, color: "text-chemistry bg-chemistry/10" },
  { key: "biology", icon: FlaskConical, color: "text-biology bg-biology/10" },
] as const;

export async function generateMetadata() { return getAdminMetadata("curriculaTitle"); }

export default async function CourseCurriculaPage({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  await requireAdminCourseAccess(courseId, { permission: "COURSES_VIEW" });
  const [t, course, curricula] = await Promise.all([
    getTranslations("Admin"),
    prisma.availableCourses.findUnique({
      where: { id: courseId },
      select: { id: true, shortCode: true, quickTestCurriculumGroupId: true },
    }),
    prisma.curriculum.findMany({
      where: { courseId },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }, { subject: "asc" }],
      select: {
        id: true,
        groupId: true,
        name: true,
        subject: true,
        isUnified: true,
        hasLessons: true,
        hasOnlineTests: true,
        isVisible: true,
        sortOrder: true,
        lessonsSourceId: true,
      },
    }),
  ]);
  if (!course) notFound();

  type Member = (typeof curricula)[number];
  type Group = { key: string; representative: Member; members: Member[] };
  const groups: Group[] = [];
  const groupMap = new Map<string, Group>();
  for (const item of curricula) {
    const key = item.isUnified ? item.groupId : item.id;
    let group = groupMap.get(key);
    if (!group) {
      group = { key, representative: item, members: [] };
      groupMap.set(key, group);
      groups.push(group);
    }
    group.members.push(item);
  }
  const subjectOrder = new Map(SUBJECTS.map((item, index) => [item.key, index]));
  groups.forEach((group) => group.members.sort((a, b) => (subjectOrder.get(a.subject) ?? 99) - (subjectOrder.get(b.subject) ?? 99)));

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("curriculaTitle")}
        actions={
          <PermissionGuard permission="COURSES_EDIT">
            <CurriculumModal
              title={t("addCurriculum")}
              trigger={<Button color="brand"><Plus className="size-4" />{t("addCurriculum")}</Button>}
              action={createCurriculum}
              courseId={course.id}
              t={t}
            />
          </PermissionGuard>
        }
      />

      <div className="grid gap-4">
        {groups.map((group, index) => {
          const curriculum = group.representative;
          const subjectCount = group.members.length;
          const isMultiSubject = subjectCount > 1;
          const isAllSubjects = subjectCount === SUBJECTS.length;
          return (
            <article key={group.key} className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
              <div className="flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-black text-foreground">{curriculum.name}</h2>
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-black ${isMultiSubject ? "bg-brand/10 text-brand" : "bg-muted text-muted-foreground"}`}>
                      <Layers3 className="size-3" />
                      {isAllSubjects ? t("unifiedCurriculum") : isMultiSubject ? t("multiSubjectCurriculum") : t("subjectCurriculum")}
                    </span>
                    {!curriculum.isVisible && <span className="rounded-full bg-muted px-2.5 py-1 text-[11px] font-black text-muted-foreground">{t("hidden")}</span>}
                  </div>

                  {(curriculum.hasLessons || curriculum.hasOnlineTests) && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {curriculum.hasLessons && <Feature icon={<ListTree className="size-3.5" />} label={t("lessons")} />}
                      {curriculum.hasOnlineTests && <Feature icon={<FileQuestion className="size-3.5" />} label={t("onlineTests")} />}
                      {course.quickTestCurriculumGroupId === curriculum.groupId && <Feature icon={<Sparkles className="size-3.5" />} label={t("curriculumQuickTestSourceBadge")} />}
                    </div>
                  )}
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-1 self-end lg:self-start">
                  <PermissionGuard permission="COURSES_EDIT">
                    <form action={moveCurriculum}><input type="hidden" name="curriculumId" value={curriculum.id} /><input type="hidden" name="direction" value="up" /><Button type="submit" size="icon" variant="ghost" disabled={index === 0} title={t("moveUp")}><ArrowUp className="size-4" /></Button></form>
                    <form action={moveCurriculum}><input type="hidden" name="curriculumId" value={curriculum.id} /><input type="hidden" name="direction" value="down" /><Button type="submit" size="icon" variant="ghost" disabled={index === groups.length - 1} title={t("moveDown")}><ArrowDown className="size-4" /></Button></form>
                    <CurriculumModal
                      title={t("manageCurriculum")}
                      trigger={<Button size="icon" variant="ghost" title={t("editLabel")}><Pencil className="size-4" /></Button>}
                      action={updateCurriculum}
                      courseId={course.id}
                      t={t}
                      curriculum={{
                        ...curriculum,
                        subjects: group.members.map((member) => member.subject),
                        isQuickTestSource: course.quickTestCurriculumGroupId === curriculum.groupId,
                      }}
                    />
                    <AdminModal title={t("deleteCurriculum")} size="md" trigger={<Button size="icon" variant="ghost" color="destructive" title={t("delete")}><Trash2 className="size-4" /></Button>}>
                      <form action={deleteCurriculum} className="grid gap-4">
                        <input type="hidden" name="curriculumId" value={curriculum.id} />
                        <p className="text-sm leading-6 text-muted-foreground">{t("deleteCurriculumWarning", { name: curriculum.name })}</p>
                        <HoldToConfirmButton label={t("holdToDelete")} holdingLabel={t("keepHolding")} />
                      </form>
                    </AdminModal>
                  </PermissionGuard>
                </div>
              </div>

              <div className="grid border-t border-border bg-muted/15 sm:grid-cols-2 xl:grid-cols-4">
                {group.members.map((member) => {
                  const subject = SUBJECTS.find((item) => item.key === member.subject)!;
                  const Icon = subject.icon;
                  return (
                    <Link
                      key={member.id}
                      href={`/admin/courses/${course.id}/curricula/${member.id}`}
                      className="group flex min-h-20 min-w-0 items-center gap-3 border-b border-border px-4 py-4 transition-colors hover:bg-background xl:border-b-0 xl:border-e last:border-e-0"
                    >
                      <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${subject.color}`}><Icon className="size-5" /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-black text-foreground">{t(member.subject)}</span>
                        <span className="mt-1 block text-xs font-bold text-muted-foreground">{t("manageCurriculum")}</span>
                      </span>
                      <ChevronLeft className="size-4 shrink-0 text-muted-foreground rtl:rotate-0 ltr:rotate-180" />
                    </Link>
                  );
                })}
              </div>
            </article>
          );
        })}
        {groups.length === 0 && (
          <div className="rounded-2xl border border-dashed border-border bg-card px-6 py-12 text-center">
            <Layers3 className="mx-auto size-8 text-muted-foreground" />
            <p className="mt-3 text-sm font-bold text-muted-foreground">{t("noCurricula")}</p>
          </div>
        )}
      </div>
    </div>
  );
}

function Feature({ icon, label }: { icon: ReactNode; label: string }) {
  return <span className="inline-flex items-center gap-1.5 rounded-lg bg-success/10 px-2.5 py-1.5 text-xs font-bold text-success">{icon}{label}</span>;
}

type Translator = Awaited<ReturnType<typeof getTranslations>>;
type CurriculumData = {
  id: string;
  name: string;
  subject: BookSubject;
  isUnified: boolean;
  hasLessons: boolean;
  hasOnlineTests: boolean;
  isQuickTestSource: boolean;
  isVisible: boolean;
  subjects?: BookSubject[];
};

function CurriculumModal({
  title,
  trigger,
  action,
  courseId,
  t,
  curriculum,
}: {
  title: string;
  trigger: ReactNode;
  action: (data: FormData) => Promise<void>;
  courseId: string;
  t: Translator;
  curriculum?: CurriculumData;
}) {
  const subjectOptions = SUBJECTS.map((item) => ({ value: item.key, label: t(item.key) }));
  return (
    <AdminModal title={title} size="lg" trigger={trigger}>
      <form action={action} className="grid gap-5 sm:grid-cols-2">
        <input type="hidden" name="courseId" value={courseId} />
        {curriculum && <input type="hidden" name="curriculumId" value={curriculum.id} />}
        <label className="grid gap-2 text-sm font-bold sm:col-span-2">
          {t("curriculumName")}
          <input name="name" required maxLength={120} defaultValue={curriculum?.name ?? ""} placeholder={t("curriculumNamePlaceholder")} />
        </label>

        <CurriculumScopeFields
          label={t("linkedSubjects")}
          selectAllLabel={t("selectAllSubjects")}
          subjects={subjectOptions}
          defaultSelected={curriculum ? (curriculum.subjects?.length ? curriculum.subjects : [curriculum.subject]) : undefined}
          lockDefault={Boolean(curriculum)}
        />

        <fieldset className="grid gap-2 sm:col-span-2">
          <legend className="mb-1 text-sm font-black">{t("curriculumFeatures")}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            <Check name="hasLessons" label={t("curriculumHasLessons")} defaultChecked={curriculum?.hasLessons ?? true} />
            <Check name="hasOnlineTests" label={t("curriculumHasOnlineTests")} defaultChecked={curriculum?.hasOnlineTests ?? false} />
            <Check name="useForQuickTests" label={t("curriculumQuickTestSource")} defaultChecked={curriculum?.isQuickTestSource ?? false} />
          </div>
          <p className="text-xs font-bold leading-5 text-muted-foreground sm:col-span-2">{t("curriculumQuickTestSourceHint")}</p>
        </fieldset>

        <div className="sm:col-span-2">
          <Check name="isVisible" label={t("visibleToStudents")} defaultChecked={curriculum?.isVisible ?? true} />
        </div>
        <Button type="submit" color="brand" className="sm:col-span-2 sm:w-fit">{curriculum ? t("saveChanges") : t("addCurriculum")}</Button>
      </form>
    </AdminModal>
  );
}

function Check({ name, label, defaultChecked }: { name: string; label: string; defaultChecked: boolean }) {
  return <label className="admin-choice-card"><input type="checkbox" name={name} defaultChecked={defaultChecked} /><span>{label}</span></label>;
}
