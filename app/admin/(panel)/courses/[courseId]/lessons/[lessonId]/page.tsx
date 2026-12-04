import { Plus } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";

import { createCurriculumSection, createLesson, deleteCurriculumSection, deleteLesson, renameCurriculumSection, renameLesson, updateCurriculumLessonSource } from "@/actions/admin/curricula";
import { deleteLessonPresentation, saveLessonPresentation } from "@/actions/admin/teacher-resources";
import { AdminActionsMenu } from "@/components/admin/AdminActionsMenu";
import { AdminBackButton } from "@/components/admin/AdminBackButton";
import { AdminModal } from "@/components/admin/AdminModal";
import { AdminSelectField } from "@/components/admin/AdminSelectField";
import { AdminLessonDropZone, AdminSortableRow } from "@/components/admin/AdminSortableRow";
import { HoldToConfirmButton } from "@/components/admin/HoldToConfirmButton";
import { PageHeader } from "@/components/admin/PageHeader";
import { PermissionGuard } from "@/components/admin/PermissionGuard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/Input";
import { requireAdminCourseAccess } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { getAdminMetadata } from "@/lib/seo";

export async function generateMetadata() { return getAdminMetadata("curriculumLessonsTitle"); }

type Translator = Awaited<ReturnType<typeof getTranslations>>;

export default async function CurriculumLessonsPage({ params }: { params: Promise<{ courseId: string; lessonId: string }> }) {
  const { courseId, lessonId: routeId } = await params;
  const curriculumId = routeId;
  await requireAdminCourseAccess(courseId, { permission: "COURSES_VIEW" });
  const [t, curriculum] = await Promise.all([
    getTranslations("Admin"),
    prisma.curriculum.findFirst({
      where: { id: curriculumId, courseId, hasLessons: true },
      select: { id: true, name: true, subject: true, hasLessons: true, lessonsSourceId: true, lessonsSource: { select: { id: true, name: true } } },
    }),
  ]);
  if (!curriculum) {
    const legacyLesson = await prisma.lesson.findFirst({ where: { id: routeId, section: { curriculum: { courseId } } }, select: { section: { select: { curriculumId: true } } } });
    if (!legacyLesson) notFound();
    redirect(`/admin/courses/${courseId}/lessons/${legacyLesson.section.curriculumId}#lesson-${routeId}`);
  }

  const [sourceOptions, sections] = await Promise.all([
    prisma.curriculum.findMany({ where: { courseId, subject: curriculum.subject, id: { not: curriculum.id }, hasLessons: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true, name: true } }),
    prisma.curriculumSection.findMany({
      where: { curriculumId: curriculum.id },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true, title: true, lessons: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true, title: true, bookPageStart: true, bookPageEnd: true, isVisibleInVideos: true, isVisibleInTests: true, presentations: { select: { id: true, title: true }, orderBy: { createdAt: "desc" } } }, take: 250 } },
      take: 100,
    }),
  ]);
  const readOnlyLinked = Boolean(curriculum.lessonsSourceId);

  return <div className="space-y-5">
    <PageHeader
      title={`${curriculum.name}: ${t(curriculum.subject)}`}
      actions={<AdminBackButton href={`/admin/courses/${courseId}/lessons`} label={t("backToLessons")} />}
    />

    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-3">
      <PermissionGuard permission="COURSES_EDIT">
        <AdminModal title={t("addSection")} size="md" trigger={<Button color="brand"><Plus className="size-4" />{t("addSection")}</Button>}>
          <form action={createCurriculumSection} className="grid gap-4">
            <input type="hidden" name="curriculumId" value={curriculum.id} />
            <label className="grid gap-2 text-sm font-bold"><span>{t("sectionName")}</span><input name="title" required maxLength={160} placeholder={t("sectionNamePlaceholder")} /></label>
            <Button type="submit" color="brand">{t("addSection")}</Button>
          </form>
        </AdminModal>
      </PermissionGuard>
      <PermissionGuard permission="COURSES_EDIT">
        <AdminModal title={t("copyLessonStructureTitle")} size="md" trigger={<Button variant="outline">{t("copyLessonStructureButton")}</Button>}>
          <form action={updateCurriculumLessonSource} className="grid gap-4">
            <input type="hidden" name="curriculumId" value={curriculum.id} />
            <AdminSelectField name="lessonsSourceId" label={t("copyLessonStructureFrom")} defaultValue={curriculum.lessonsSourceId ?? ""} options={[{ value: "", label: t("ownLessonStructure") }, ...sourceOptions.map((source) => ({ value: source.id, label: source.name }))]} />
            <Button type="submit" color="brand">{t("saveChanges")}</Button>
          </form>
        </AdminModal>
      </PermissionGuard>
    </div>

    {readOnlyLinked && curriculum.lessonsSource && <div className="rounded-xl bg-brand/5 px-4 py-3 text-sm font-bold text-brand ring-1 ring-brand/15">{t("usingLinkedLessonStructure", { name: curriculum.lessonsSource.name })}</div>}

    <div className="space-y-4">
      {sections.map((section) => <AdminSortableRow key={section.id} kind="section" itemId={section.id} contextId={curriculum.id} handleLabel={t("dragSection")} className="rounded-2xl border border-border bg-card p-3 sm:p-4">
        <section>
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0"><h2 className="truncate font-black">{section.title}</h2><p className="mt-1 text-xs font-bold text-muted-foreground">{t("lessonsCount", { count: section.lessons.length })}</p></div>
            {!readOnlyLinked && <PermissionGuard permission="COURSES_EDIT"><SectionMenu t={t} section={section} /></PermissionGuard>}
          </div>
          <AdminLessonDropZone sectionId={section.id} contextId={curriculum.id} className="mt-3 min-h-12 space-y-1.5 rounded-xl bg-muted/15 p-2">
            {section.lessons.map((lesson) => <AdminSortableRow key={lesson.id} kind="lesson" itemId={lesson.id} contextId={curriculum.id} containerId={section.id} handleLabel={t("dragLesson")} className="rounded-xl bg-background px-2 py-2 ring-1 ring-border/70">
              <article id={`lesson-${lesson.id}`} className="flex items-center justify-between gap-3">
                <p className="min-w-0 flex-1 truncate text-sm font-black">{lesson.title}</p>
                {!readOnlyLinked && <PermissionGuard permission="COURSES_EDIT"><LessonMenu t={t} lesson={lesson} courseId={courseId} /></PermissionGuard>}
              </article>
            </AdminSortableRow>)}
            {section.lessons.length === 0 && <p className="p-4 text-center text-xs font-semibold text-muted-foreground">{t("dropLessonsHere")}</p>}
          </AdminLessonDropZone>
        </section>
      </AdminSortableRow>)}
      {sections.length === 0 && <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center text-sm text-muted-foreground">{t("noCurriculumSections")}</div>}
    </div>
  </div>;
}

function SectionMenu({ t, section }: { t: Translator; section: { id: string; title: string } }) {
  return <AdminActionsMenu label={t("actionsColumn")}>
    <AdminModal title={t("addLesson")} size="md" trigger={<Button size="sm" variant="ghost">{t("addLesson")}</Button>}>
      <form action={createLesson} className="grid gap-4"><input type="hidden" name="sectionId" value={section.id} /><label className="grid gap-2 text-sm font-bold"><span>{t("lessonName")}</span><input name="title" required maxLength={180} /></label><Button type="submit" color="brand">{t("addLesson")}</Button></form>
    </AdminModal>
    <AdminModal title={t("editSection")} size="md" trigger={<Button size="sm" variant="ghost">{t("editLabel")}</Button>}>
      <form action={renameCurriculumSection} className="grid gap-4"><input type="hidden" name="sectionId" value={section.id} /><label className="grid gap-2 text-sm font-bold"><span>{t("sectionName")}</span><input name="title" required maxLength={160} defaultValue={section.title} /></label><Button type="submit" color="brand">{t("saveChanges")}</Button></form>
    </AdminModal>
    <AdminModal title={t("delete")} size="sm" trigger={<Button size="sm" variant="ghost" color="destructive">{t("delete")}</Button>}>
      <form action={deleteCurriculumSection} className="grid gap-4"><input type="hidden" name="sectionId" value={section.id} /><HoldToConfirmButton label={t("holdToDelete")} holdingLabel={t("keepHolding")} showIcon={false} /></form>
    </AdminModal>
  </AdminActionsMenu>;
}

function LessonMenu({ t, lesson, courseId }: { t: Translator; lesson: { id: string; title: string; bookPageStart: number | null; bookPageEnd: number | null; isVisibleInVideos: boolean; isVisibleInTests: boolean; presentations: Array<{ id: string; title: string }> }; courseId: string }) {
  return <AdminActionsMenu label={t("actionsColumn")}>
    <Button asChild size="sm" variant="ghost"><Link href={`/admin/courses/${courseId}/questions?lessonId=${encodeURIComponent(lesson.id)}`}>إدارة أسئلة وتعليقات الدرس</Link></Button>
    <AdminModal title="إدارة عرض الدرس" size="md" trigger={<Button size="sm" variant="ghost">إدارة العرض PDF</Button>}><div className="grid gap-4"><form action={saveLessonPresentation} className="grid gap-3 rounded-xl border border-border p-3"><input type="hidden" name="lessonId" value={lesson.id}/><label className="grid gap-2 text-sm font-bold">اسم العرض<Input name="title" required maxLength={180} placeholder={lesson.title}/></label><label className="grid gap-2 text-sm font-bold">ملف PDF<input type="file" name="file" accept="application/pdf,.pdf" required className="min-h-11 rounded-xl border border-border bg-background p-2 text-sm"/><span className="text-xs font-normal text-muted-foreground">حتى 20 MB. سيظهر للمعلم المسند إلى مادة هذا الدرس.</span></label><Button type="submit" color="brand">رفع العرض</Button></form><div className="space-y-2">{lesson.presentations.map((presentation)=><div key={presentation.id} className="flex items-center justify-between gap-3 rounded-xl border border-border p-3"><span className="truncate text-sm font-bold">{presentation.title}</span><form action={deleteLessonPresentation}><input type="hidden" name="presentationId" value={presentation.id}/><Button type="submit" variant="outline" color="destructive" size="sm">حذف</Button></form></div>)}{!lesson.presentations.length&&<p className="text-center text-xs text-muted-foreground">لا توجد عروض مضافة لهذا الدرس.</p>}</div></div></AdminModal>
    <AdminModal title={t("editLesson")} size="md" trigger={<Button size="sm" variant="ghost">{t("editLabel")}</Button>}>
      <form action={renameLesson} className="grid gap-4"><input type="hidden" name="lessonId" value={lesson.id} /><label className="grid gap-2 text-sm font-bold"><span>{t("lessonName")}</span><input name="title" required maxLength={180} defaultValue={lesson.title} /></label><div className="grid gap-3 sm:grid-cols-2"><label className="grid gap-2 text-sm font-bold"><span>{t("bookPageStart")}</span><input name="bookPageStart" type="number" min={1} step={1} defaultValue={lesson.bookPageStart ?? ""} /></label><label className="grid gap-2 text-sm font-bold"><span>{t("bookPageEnd")}</span><input name="bookPageEnd" type="number" min={1} step={1} defaultValue={lesson.bookPageEnd ?? ""} /></label></div><fieldset className="grid gap-3 rounded-xl border border-border p-3 text-sm"><legend className="px-1 font-black">ظهور الدرس للطلاب</legend><label className="flex items-center gap-2"><input type="hidden" name="isVisibleInVideos" value="false"/><input type="checkbox" name="isVisibleInVideos" value="true" defaultChecked={lesson.isVisibleInVideos} className="size-4 accent-brand"/>إظهار الدرس في قائمة الفيديوهات</label><label className="flex items-center gap-2"><input type="hidden" name="isVisibleInTests" value="false"/><input type="checkbox" name="isVisibleInTests" value="true" defaultChecked={lesson.isVisibleInTests} className="size-4 accent-brand"/>إتاحة أسئلته في الاختبارات</label><p className="text-xs leading-5 text-muted-foreground">إخفاء العرض لا يحذف الدرس أو أسئلته؛ يمكنك إعادتهما لاحقاً.</p></fieldset><p className="text-xs leading-5 text-muted-foreground">{t("bookPageRangeHelp")}</p><Button type="submit" color="brand">{t("saveChanges")}</Button></form>
    </AdminModal>
    <AdminModal title={t("delete")} size="sm" trigger={<Button size="sm" variant="ghost" color="destructive">{t("delete")}</Button>}>
      <form action={deleteLesson} className="grid gap-4"><input type="hidden" name="lessonId" value={lesson.id} /><HoldToConfirmButton label={t("holdToDelete")} holdingLabel={t("keepHolding")} showIcon={false} /></form>
    </AdminModal>
  </AdminActionsMenu>;
}
