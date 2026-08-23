import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowDown, ArrowLeft, ArrowUp, Link2, Pencil, Plus, Trash2 } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import {
  createCurriculumSection,
  createLesson,
  deleteCurriculumSection,
  deleteLesson,
  moveCurriculumSection,
  moveLesson,
  renameCurriculumSection,
  renameLesson,
} from "@/actions/admin/curricula";
import { AdminModal } from "@/components/admin/AdminModal";
import { PageHeader } from "@/components/admin/PageHeader";
import { PermissionGuard } from "@/components/admin/PermissionGuard";
import { Button } from "@/components/ui/Button";
import { requireAdminCourseAccess } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { getAdminMetadata } from "@/lib/seo";

export async function generateMetadata() { return getAdminMetadata("curriculumLessonsTitle"); }

export default async function CurriculumLessonsPage({ params }: { params: Promise<{ courseId: string; curriculumId: string }> }) {
  const { courseId, curriculumId } = await params;
  await requireAdminCourseAccess(courseId, { permission: "COURSES_VIEW" });
  const [t, curriculum] = await Promise.all([
    getTranslations("Admin"),
    prisma.curriculum.findFirst({
      where: { id: curriculumId, courseId },
      select: {
        id: true, name: true, subject: true, hasLessons: true, lessonsSourceId: true,
        lessonsSource: { select: { id: true, name: true } },
      },
    }),
  ]);
  if (!curriculum) notFound();

  const structureId = curriculum.lessonsSourceId ?? curriculum.id;
  const sections = await prisma.curriculumSection.findMany({
    where: { curriculumId: structureId },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: { id: true, title: true, lessons: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true, title: true } } },
  });
  const readOnlyLinked = Boolean(curriculum.lessonsSourceId);

  return (
    <div className="space-y-6">
      <PageHeader
        title={curriculum.name}
        description={t("curriculumLessonsDescription")}
        actions={<Button asChild variant="outline"><Link href={`/admin/courses/${courseId}/curricula`}><ArrowLeft className="size-4 rtl:rotate-180" />{t("backToCurricula")}</Link></Button>}
      />

      {!curriculum.hasLessons && <div className="rounded-2xl border border-amber-500/25 bg-amber-500/10 p-4 text-sm font-bold text-amber-800 dark:text-amber-200">{t("lessonsDisabledForCurriculum")}</div>}
      {readOnlyLinked && curriculum.lessonsSource && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand/20 bg-brand/5 p-4">
          <div className="flex items-center gap-2 text-sm font-bold text-brand"><Link2 className="size-4" />{t("usingLinkedLessonStructure", { name: curriculum.lessonsSource.name })}</div>
          <Button asChild size="sm" variant="outline"><Link href={`/admin/courses/${courseId}/curricula/${curriculum.lessonsSource.id}`}>{t("editSourceCurriculum")}</Link></Button>
        </div>
      )}

      {!readOnlyLinked && (
        <PermissionGuard permission="COURSES_EDIT">
          <AdminModal title={t("addSection")} trigger={<Button color="brand"><Plus className="size-4" />{t("addSection")}</Button>}>
            <form action={createCurriculumSection} className="grid gap-4"><input type="hidden" name="curriculumId" value={curriculum.id} /><label className="grid gap-2 text-sm font-bold">{t("sectionName")}<input name="title" required maxLength={160} placeholder={t("sectionNamePlaceholder")} /></label><Button type="submit" color="brand">{t("addSection")}</Button></form>
          </AdminModal>
        </PermissionGuard>
      )}

      <div className="space-y-4">
        {sections.map((section, sectionIndex) => (
          <section key={section.id} className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-muted/35 px-5 py-4">
              <div><h2 className="font-black">{section.title}</h2><p className="mt-1 text-xs text-muted-foreground">{t("lessonsCount", { count: section.lessons.length })}</p></div>
              {!readOnlyLinked && <PermissionGuard permission="COURSES_EDIT"><div className="flex items-center gap-1">
                <form action={moveCurriculumSection}><input type="hidden" name="sectionId" value={section.id} /><input type="hidden" name="direction" value="up" /><Button type="submit" size="icon" variant="ghost" disabled={sectionIndex === 0}><ArrowUp className="size-4" /></Button></form>
                <form action={moveCurriculumSection}><input type="hidden" name="sectionId" value={section.id} /><input type="hidden" name="direction" value="down" /><Button type="submit" size="icon" variant="ghost" disabled={sectionIndex === sections.length - 1}><ArrowDown className="size-4" /></Button></form>
                <EditTextModal title={t("editSection")} fieldLabel={t("sectionName")} value={section.title} hiddenName="sectionId" hiddenValue={section.id} action={renameCurriculumSection} t={t} />
                <AdminModal title={t("deleteSection")} size="md" trigger={<Button size="icon" variant="ghost" color="destructive"><Trash2 className="size-4" /></Button>}><form action={deleteCurriculumSection} className="grid gap-4"><input type="hidden" name="sectionId" value={section.id} /><p className="text-sm leading-7 text-muted-foreground">{t("deleteSectionWarning")}</p><Button type="submit" color="destructive">{t("confirmDelete")}</Button></form></AdminModal>
              </div></PermissionGuard>}
            </div>
            <div className="divide-y divide-border">
              {section.lessons.map((lesson, lessonIndex) => (
                <article key={lesson.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                  <div className="flex min-w-0 items-center gap-3"><span className="grid size-7 shrink-0 place-items-center rounded-lg bg-brand/10 text-xs font-black text-brand">{lessonIndex + 1}</span><p className="truncate text-sm font-bold">{lesson.title}</p></div>
                  {!readOnlyLinked && <PermissionGuard permission="COURSES_EDIT"><div className="flex items-center gap-1">
                    <form action={moveLesson}><input type="hidden" name="lessonId" value={lesson.id} /><input type="hidden" name="direction" value="up" /><Button type="submit" size="icon" variant="ghost" disabled={lessonIndex === 0}><ArrowUp className="size-4" /></Button></form>
                    <form action={moveLesson}><input type="hidden" name="lessonId" value={lesson.id} /><input type="hidden" name="direction" value="down" /><Button type="submit" size="icon" variant="ghost" disabled={lessonIndex === section.lessons.length - 1}><ArrowDown className="size-4" /></Button></form>
                    <EditTextModal title={t("editLesson")} fieldLabel={t("lessonName")} value={lesson.title} hiddenName="lessonId" hiddenValue={lesson.id} action={renameLesson} t={t} />
                    <form action={deleteLesson}><input type="hidden" name="lessonId" value={lesson.id} /><Button type="submit" size="icon" variant="ghost" color="destructive"><Trash2 className="size-4" /></Button></form>
                  </div></PermissionGuard>}
                </article>
              ))}
              {!readOnlyLinked && <PermissionGuard permission="COURSES_EDIT"><div className="p-4"><AdminModal title={t("addLesson")} trigger={<Button size="sm" variant="outline"><Plus className="size-4" />{t("addLesson")}</Button>}><form action={createLesson} className="grid gap-4"><input type="hidden" name="sectionId" value={section.id} /><label className="grid gap-2 text-sm font-bold">{t("lessonName")}<input name="title" required maxLength={180} placeholder={t("lessonNamePlaceholder")} /></label><Button type="submit" color="brand">{t("addLesson")}</Button></form></AdminModal></div></PermissionGuard>}
            </div>
          </section>
        ))}
        {sections.length === 0 && <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center text-sm text-muted-foreground">{t("noCurriculumSections")}</div>}
      </div>
    </div>
  );
}

type Translator = Awaited<ReturnType<typeof getTranslations>>;
function EditTextModal({ title, fieldLabel, value, hiddenName, hiddenValue, action, t }: { title: string; fieldLabel: string; value: string; hiddenName: string; hiddenValue: string; action: (data: FormData) => Promise<void>; t: Translator }) {
  return <AdminModal title={title} trigger={<Button size="icon" variant="ghost"><Pencil className="size-4" /></Button>}><form action={action} className="grid gap-4"><input type="hidden" name={hiddenName} value={hiddenValue} /><label className="grid gap-2 text-sm font-bold">{fieldLabel}<input name="title" required maxLength={180} defaultValue={value} /></label><Button type="submit" color="brand">{t("saveChanges")}</Button></form></AdminModal>;
}
