import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, Atom, Beaker, BookOpen, Calculator, FileQuestion, FlaskConical, Link2, ListTree, Pencil, Plus, Trash2 } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { createCurriculum, deleteCurriculum, moveCurriculum, updateCurriculum } from "@/actions/admin/curricula";
import type { BookSubject } from "@/app/generated/prisma/enums";
import { AdminModal } from "@/components/admin/AdminModal";
import { PageHeader } from "@/components/admin/PageHeader";
import { PermissionGuard } from "@/components/admin/PermissionGuard";
import { Button } from "@/components/ui/Button";
import { requireAdminCourseAccess } from "@/lib/admin";
import { getCourseDisplayName } from "@/lib/course-code";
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
  const [t, courseT, course, curricula] = await Promise.all([
    getTranslations("Admin"),
    getTranslations("MyContent"),
    prisma.availableCourses.findUnique({ where: { id: courseId }, select: { id: true, shortCode: true } }),
    prisma.curriculum.findMany({
      where: { courseId },
      orderBy: [{ subject: "asc" }, { sortOrder: "asc" }, { createdAt: "asc" }],
      select: {
        id: true, name: true, subject: true, hasBooks: true, hasLessons: true, hasOnlineTests: true, isVisible: true, sortOrder: true,
        lessonsSourceId: true,
        lessonsSource: { select: { id: true, name: true, _count: { select: { sections: true } } } },
        _count: { select: { books: true, sections: true, linkedCurricula: true } },
      },
    }),
  ]);
  if (!course) notFound();
  const courseName = getCourseDisplayName(course.shortCode, (key) => courseT(key));
  const sourceOptions = curricula.map((item) => ({ id: item.id, name: item.name, subject: item.subject }));

  return (
    <div className="space-y-7">
      <PageHeader
        title={t("curriculaTitle")}
        description={t("curriculaDescription", { course: courseName })}
      />

      <div className="grid gap-5 xl:grid-cols-2">
        {SUBJECTS.map(({ key, icon: Icon, color }) => {
          const rows = curricula.filter((item) => item.subject === key);
          return (
            <section key={key} className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
              <div className="flex items-center justify-between border-b border-border bg-muted/35 px-5 py-4">
                <div className="flex items-center gap-3"><span className={`grid size-10 place-items-center rounded-xl ${color}`}><Icon className="size-5" /></span><div><h2 className="font-black">{t(key)}</h2><p className="text-xs text-muted-foreground">{t("curriculaCount", { count: rows.length })}</p></div></div>
                <PermissionGuard permission="COURSES_EDIT"><CurriculumModal title={t("addCurriculum")} trigger={<Button size="sm" variant="outline"><Plus className="size-4" />{t("add")}</Button>} action={createCurriculum} courseId={course.id} t={t} sources={sourceOptions} defaultSubject={key} /></PermissionGuard>
              </div>
              <div className="divide-y divide-border">
                {rows.map((curriculum, index) => (
                  <article key={curriculum.id} className="p-5">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link href={`/admin/courses/${course.id}/curricula/${curriculum.id}`} className="text-base font-black text-foreground hover:text-brand">{curriculum.name}</Link>
                          {!curriculum.isVisible && <span className="rounded-full bg-muted px-2 py-1 text-[11px] font-bold text-muted-foreground">{t("hidden")}</span>}
                          {curriculum.lessonsSource && <span className="inline-flex items-center gap-1 rounded-full bg-brand/10 px-2 py-1 text-[11px] font-bold text-brand"><Link2 className="size-3" />{t("linkedToCurriculum", { name: curriculum.lessonsSource.name })}</span>}
                        </div>
                        <div className="mt-3 flex flex-wrap gap-2 text-xs font-bold">
                          <Feature active={curriculum.hasBooks} icon={<BookOpen className="size-3.5" />} label={t("books")} />
                          <Feature active={curriculum.hasLessons} icon={<ListTree className="size-3.5" />} label={t("lessons")} />
                          <Feature active={curriculum.hasOnlineTests} icon={<FileQuestion className="size-3.5" />} label={t("onlineTests")} />
                        </div>
                        <p className="mt-3 text-xs text-muted-foreground">{t("curriculumStats", { sections: curriculum.lessonsSource?._count.sections ?? curriculum._count.sections, books: curriculum._count.books })}</p>
                      </div>
                      <div className="flex items-center gap-1">
                        <PermissionGuard permission="COURSES_EDIT">
                          <form action={moveCurriculum}><input type="hidden" name="curriculumId" value={curriculum.id} /><input type="hidden" name="direction" value="up" /><Button type="submit" size="icon" variant="ghost" disabled={index === 0} title={t("moveUp")}><ArrowUp className="size-4" /></Button></form>
                          <form action={moveCurriculum}><input type="hidden" name="curriculumId" value={curriculum.id} /><input type="hidden" name="direction" value="down" /><Button type="submit" size="icon" variant="ghost" disabled={index === rows.length - 1} title={t("moveDown")}><ArrowDown className="size-4" /></Button></form>
                          <CurriculumModal title={t("editCurriculum")} trigger={<Button size="icon" variant="ghost" title={t("editLabel")}><Pencil className="size-4" /></Button>} action={updateCurriculum} courseId={course.id} t={t} sources={sourceOptions} curriculum={curriculum} />
                        </PermissionGuard>
                        <Button asChild size="sm" variant="outline"><Link href={`/admin/courses/${course.id}/curricula/${curriculum.id}`}>{t("manageLessons")}</Link></Button>
                      </div>
                    </div>
                  </article>
                ))}
                {rows.length === 0 && <p className="p-7 text-center text-sm text-muted-foreground">{t("noCurriculaForSubject")}</p>}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function Feature({ active, icon, label }: { active: boolean; icon: ReactNode; label: string }) {
  return <span className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 ${active ? "bg-success/10 text-success" : "bg-muted text-muted-foreground opacity-60"}`}>{icon}{label}</span>;
}

type Translator = Awaited<ReturnType<typeof getTranslations>>;
type Source = { id: string; name: string; subject: BookSubject };
type CurriculumData = { id: string; name: string; subject: BookSubject; hasBooks: boolean; hasLessons: boolean; hasOnlineTests: boolean; isVisible: boolean; lessonsSourceId: string | null };

function CurriculumModal({ title, trigger, action, courseId, t, sources, curriculum, defaultSubject }: { title: string; trigger: ReactNode; action: (data: FormData) => Promise<void>; courseId: string; t: Translator; sources: Source[]; curriculum?: CurriculumData; defaultSubject?: BookSubject }) {
  const selectedSubject = curriculum?.subject ?? defaultSubject ?? "math";
  return (
    <AdminModal title={title} size="lg" trigger={trigger}>
      <div className="grid gap-4">
        <form action={action} className="grid gap-5 sm:grid-cols-2">
          <input type="hidden" name="courseId" value={courseId} />{curriculum && <input type="hidden" name="curriculumId" value={curriculum.id} />}
          <label className="grid gap-2 text-sm font-bold sm:col-span-2">{t("curriculumName")}<input name="name" required maxLength={120} defaultValue={curriculum?.name ?? ""} placeholder={t("curriculumNamePlaceholder")} /></label>
          <label className="grid gap-2 text-sm font-bold">{t("subjectLabel")}<select name="subject" defaultValue={selectedSubject}>{SUBJECTS.map((item) => <option key={item.key} value={item.key}>{t(item.key)}</option>)}</select></label>
          <label className="grid gap-2 text-sm font-bold">{t("lessonStructureSource")}<select name="lessonsSourceId" defaultValue={curriculum?.lessonsSourceId ?? ""}><option value="">{t("ownLessonStructure")}</option>{sources.filter((item) => item.subject === selectedSubject && item.id !== curriculum?.id).map((item) => <option key={item.id} value={item.id}>{item.name} · {t(item.subject)}</option>)}</select></label>
          <fieldset className="grid gap-2 sm:col-span-2"><legend className="mb-1 text-sm font-black">{t("curriculumFeatures")}</legend><div className="grid gap-2 sm:grid-cols-2">
            <Check name="hasBooks" label={t("curriculumHasBooks")} defaultChecked={curriculum?.hasBooks ?? true} />
            <Check name="hasLessons" label={t("curriculumHasLessons")} defaultChecked={curriculum?.hasLessons ?? true} />
            <Check name="hasOnlineTests" label={t("curriculumHasOnlineTests")} defaultChecked={curriculum?.hasOnlineTests ?? false} />
            <Check name="isVisible" label={t("visibleToStudents")} defaultChecked={curriculum?.isVisible ?? true} />
          </div></fieldset>
          <Button type="submit" color="brand" className="sm:col-span-2 sm:w-fit">{t("saveChanges")}</Button>
        </form>
        {curriculum && <PermissionGuard permission="COURSES_EDIT"><form action={deleteCurriculum} className="border-t border-border pt-3"><input type="hidden" name="curriculumId" value={curriculum.id} /><Button type="submit" color="destructive" variant="ghost"><Trash2 className="size-4" />{t("delete")}</Button></form></PermissionGuard>}
      </div>
    </AdminModal>
  );
}

function Check({ name, label, defaultChecked }: { name: string; label: string; defaultChecked: boolean }) {
  return <label className="admin-choice-card"><input type="checkbox" name={name} defaultChecked={defaultChecked} /><span>{label}</span></label>;
}
