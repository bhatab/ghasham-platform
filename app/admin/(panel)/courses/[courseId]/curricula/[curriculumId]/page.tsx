import Link from "next/link";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  Link2,
  Pencil,
  Plus,
  Settings2,
  Star,
  Trash2,
  Video,
} from "lucide-react";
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
  updateCurriculumLessonSource,
} from "@/actions/admin/curricula";
import { deleteLessonVideo, saveLessonVideo, setDefaultLessonVideo } from "@/actions/admin/lessons";
import { AdminModal } from "@/components/admin/AdminModal";
import { HoldToConfirmButton } from "@/components/admin/HoldToConfirmButton";
import { PageHeader } from "@/components/admin/PageHeader";
import { PermissionGuard } from "@/components/admin/PermissionGuard";
import { Button } from "@/components/ui/Button";
import { requireAdminCourseAccess } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { getAdminMetadata } from "@/lib/seo";

export async function generateMetadata() {
  return getAdminMetadata("curriculumLessonsTitle");
}

type Translator = Awaited<ReturnType<typeof getTranslations>>;
type InstructorOption = { id: string; name: string };
type LessonItem = {
  id: string;
  title: string;
  videos: Array<{
    id: string;
    youtubeVideoId: string;
    instructorId: string;
    isDefault: boolean;
    instructor: { name: string };
  }>;
  _count: { questions: number; practiceQuestions: number };
};

export default async function CurriculumLessonsPage({
  params,
}: {
  params: Promise<{ courseId: string; curriculumId: string }>;
}) {
  const { courseId, curriculumId } = await params;
  await requireAdminCourseAccess(courseId, { permission: "COURSES_VIEW" });

  const [t, curriculum] = await Promise.all([
    getTranslations("Admin"),
    prisma.curriculum.findFirst({
      where: { id: curriculumId, courseId },
      select: {
        id: true,
        name: true,
        subject: true,
        hasLessons: true,
        lessonsSourceId: true,
        lessonsSource: { select: { id: true, name: true } },
      },
    }),
  ]);
  if (!curriculum) notFound();

  const [instructors, sourceOptions, sections] = await Promise.all([
    prisma.instructor.findMany({
      where: { courseId, subject: curriculum.subject, isActive: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true, name: true },
    }),
    prisma.curriculum.findMany({
      where: { courseId, subject: curriculum.subject, id: { not: curriculum.id } },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true, name: true },
    }),
    prisma.curriculumSection.findMany({
      where: { curriculumId: curriculum.id },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        title: true,
        lessons: {
          orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
          select: {
            id: true,
            title: true,
            videos: {
              orderBy: [{ isDefault: "desc" }, { sortOrder: "asc" }, { createdAt: "asc" }],
              select: {
                id: true,
                youtubeVideoId: true,
                instructorId: true,
                isDefault: true,
                instructor: { select: { name: true } },
              },
            },
            _count: { select: { questions: true, practiceQuestions: true } },
          },
        },
      },
    }),
  ]);

  const copiedFromCurriculum = Boolean(curriculum.lessonsSourceId);
  const readOnlyLinked = false;

  return (
    <div className="space-y-5">
      <PageHeader
        title={`${t(curriculum.subject)}: ${curriculum.name}`}
        actions={
          <Button asChild variant="outline">
            <Link href={`/admin/courses/${courseId}/curricula`}>
              <ArrowLeft className="size-4 rtl:rotate-180" />
              {t("backToCurricula")}
            </Link>
          </Button>
        }
      />

      {!curriculum.hasLessons && (
        <div className="rounded-2xl border border-amber-500/25 bg-amber-500/10 p-4 text-sm font-bold text-amber-800 dark:text-amber-200">
          {t("lessonsDisabledForCurriculum")}
        </div>
      )}

      {copiedFromCurriculum && curriculum.lessonsSource && (
        <div className="rounded-xl bg-brand/5 px-4 py-3 text-sm font-bold text-brand ring-1 ring-brand/15">
          {t("usingLinkedLessonStructure", { name: curriculum.lessonsSource.name })}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-card p-3 shadow-sm ring-1 ring-border">
          <PermissionGuard permission="COURSES_EDIT">
            <AdminModal
              title={t("addSection")}
              size="md"
              trigger={
                <Button color="brand">
                  <Plus className="size-4" />
                  {t("addSection")}
                </Button>
              }
            >
              <form action={createCurriculumSection} className="grid gap-4">
                <input type="hidden" name="curriculumId" value={curriculum.id} />
                <label className="grid gap-2 text-sm font-bold">
                  {t("sectionName")}
                  <input name="title" required maxLength={160} autoFocus placeholder={t("sectionNamePlaceholder")} />
                </label>
                <Button type="submit" color="brand">{t("addSection")}</Button>
              </form>
            </AdminModal>
          </PermissionGuard>

          <PermissionGuard permission="COURSES_EDIT">
            <AdminModal
              title={t("lessonStructureSource")}
              size="md"
              trigger={
                <Button variant="ghost">
                  <Link2 className="size-4" />
                  {t("linkLessons")}
                </Button>
              }
            >
              <form action={updateCurriculumLessonSource} className="grid gap-4">
                <input type="hidden" name="curriculumId" value={curriculum.id} />
                <label className="grid gap-2 text-sm font-bold">
                  {t("lessonStructureSource")}
                  <select name="lessonsSourceId" defaultValue={curriculum.lessonsSourceId ?? ""}>
                    <option value="">{t("ownLessonStructure")}</option>
                    {sourceOptions.map((source) => (
                      <option key={source.id} value={source.id}>{source.name}</option>
                    ))}
                  </select>
                </label>
                <Button type="submit" color="brand">{t("saveChanges")}</Button>
              </form>
            </AdminModal>
          </PermissionGuard>
        </div>

      <div className="space-y-4">
        {sections.map((section, sectionIndex) => (
          <section key={section.id} className="overflow-hidden rounded-2xl bg-card shadow-sm ring-1 ring-border">
            <div className="flex flex-col gap-3 bg-muted/25 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <div className="min-w-0">
                <h2 className="truncate font-black">{section.title}</h2>
                <p className="mt-0.5 text-xs font-bold text-muted-foreground">
                  {t("lessonsCount", { count: section.lessons.length })}
                </p>
              </div>

              {!readOnlyLinked && (
                <PermissionGuard permission="COURSES_EDIT">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <AdminModal
                      title={t("addLesson")}
                      size="md"
                      trigger={
                        <Button size="sm" color="brand">
                          <Plus className="size-4" />
                          {t("addLesson")}
                        </Button>
                      }
                    >
                      <form action={createLesson} className="grid gap-4">
                        <input type="hidden" name="sectionId" value={section.id} />
                        <label className="grid gap-2 text-sm font-bold">
                          {t("lessonName")}
                          <input name="title" required maxLength={180} autoFocus placeholder={t("lessonNamePlaceholder")} />
                        </label>
                        <Button type="submit" color="brand">{t("addLesson")}</Button>
                      </form>
                    </AdminModal>

                    <SectionSettings
                      t={t}
                      sectionId={section.id}
                      title={section.title}
                      canMoveUp={sectionIndex > 0}
                      canMoveDown={sectionIndex < sections.length - 1}
                    />
                  </div>
                </PermissionGuard>
              )}
            </div>

            <div className="p-2 sm:p-3">
              <div className="space-y-1.5">
                {section.lessons.map((lesson, lessonIndex) => (
                  <article
                    key={lesson.id}
                    id={`lesson-${lesson.id}`}
                    className="flex flex-col gap-3 rounded-xl px-3 py-3 transition-colors hover:bg-muted/35 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand/10 text-xs font-black text-brand">
                          {lessonIndex + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-black">{lesson.title}</p>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] font-bold text-muted-foreground">
                            <span className={lesson.videos.length ? "text-success" : "text-amber-600 dark:text-amber-300"}>
                              {lesson.videos.length ? t("videoCount", { count: lesson.videos.length }) : t("noLessonVideos")}
                            </span>
                            {lesson._count.questions > 0 && <span>· {t("studentQuestions")}: {lesson._count.questions}</span>}
                            {lesson._count.practiceQuestions > 0 && <span>· {t("practiceQuestionsCount", { count: lesson._count.practiceQuestions })}</span>}
                          </div>
                        </div>
                      </div>
                    </div>

                    {!readOnlyLinked && (
                      <PermissionGuard permission="COURSES_EDIT">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <form action={moveLesson}>
                            <input type="hidden" name="lessonId" value={lesson.id} />
                            <input type="hidden" name="direction" value="up" />
                            <Button type="submit" size="icon-sm" variant="ghost" disabled={lessonIndex === 0} title={t("moveUp")}>
                              <ArrowUp className="size-4" />
                            </Button>
                          </form>
                          <form action={moveLesson}>
                            <input type="hidden" name="lessonId" value={lesson.id} />
                            <input type="hidden" name="direction" value="down" />
                            <Button type="submit" size="icon-sm" variant="ghost" disabled={lessonIndex === section.lessons.length - 1} title={t("moveDown")}>
                              <ArrowDown className="size-4" />
                            </Button>
                          </form>
                          <LessonEditorModal
                            t={t}
                            lesson={lesson}
                            instructors={instructors}
                            subjectLabel={t(curriculum.subject)}
                          />
                        </div>
                      </PermissionGuard>
                    )}
                  </article>
                ))}

                {section.lessons.length === 0 && (
                  <div className="p-7 text-center text-sm text-muted-foreground">{t("noCurriculumSections")}</div>
                )}
              </div>
            </div>
          </section>
        ))}

        {sections.length === 0 && (
          <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center text-sm text-muted-foreground">
            {t("noCurriculumSections")}
          </div>
        )}
      </div>
    </div>
  );
}

function SectionSettings({
  t,
  sectionId,
  title,
  canMoveUp,
  canMoveDown,
}: {
  t: Translator;
  sectionId: string;
  title: string;
  canMoveUp: boolean;
  canMoveDown: boolean;
}) {
  return (
    <AdminModal
      title={t("editSection")}
      size="md"
      trigger={
        <Button size="icon-sm" variant="ghost" title={t("editSection")}>
          <Settings2 className="size-4" />
        </Button>
      }
    >
      <div className="space-y-5">
        <form action={renameCurriculumSection} className="grid gap-3">
          <input type="hidden" name="sectionId" value={sectionId} />
          <label className="grid gap-2 text-sm font-bold">
            {t("sectionName")}
            <input name="title" required maxLength={160} defaultValue={title} />
          </label>
          <Button type="submit" color="brand">{t("saveChanges")}</Button>
        </form>

        <div className="flex items-center gap-2 border-t border-border pt-4">
          <form action={moveCurriculumSection}>
            <input type="hidden" name="sectionId" value={sectionId} />
            <input type="hidden" name="direction" value="up" />
            <Button type="submit" variant="outline" disabled={!canMoveUp}>
              <ArrowUp className="size-4" />{t("moveUp")}
            </Button>
          </form>
          <form action={moveCurriculumSection}>
            <input type="hidden" name="sectionId" value={sectionId} />
            <input type="hidden" name="direction" value="down" />
            <Button type="submit" variant="outline" disabled={!canMoveDown}>
              <ArrowDown className="size-4" />{t("moveDown")}
            </Button>
          </form>
        </div>

        <form action={deleteCurriculumSection} className="border-t border-border pt-4">
          <input type="hidden" name="sectionId" value={sectionId} />
          <HoldToConfirmButton label={t("holdToDelete")} holdingLabel={t("keepHolding")} />
        </form>
      </div>
    </AdminModal>
  );
}

function LessonEditorModal({
  t,
  lesson,
  instructors,
  subjectLabel,
}: {
  t: Translator;
  lesson: LessonItem;
  instructors: InstructorOption[];
  subjectLabel: string;
}) {
  return (
    <AdminModal
      title={t("manageLesson")}
      size="lg"
      trigger={
        <Button size="sm" variant="outline" color="brand">
          <Settings2 className="size-4" />
          {t("manageVideo")}
        </Button>
      }
    >
      <div className="space-y-6">
        <form action={renameLesson} className="grid gap-3 rounded-2xl bg-muted/25 p-4 ring-1 ring-border/70 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
          <input type="hidden" name="lessonId" value={lesson.id} />
          <label className="grid gap-2 text-sm font-bold">
            {t("lessonName")}
            <input name="title" required maxLength={180} defaultValue={lesson.title} />
          </label>
          <Button type="submit" color="brand">
            <Pencil className="size-4" />{t("saveChanges")}
          </Button>
        </form>

        <section>
          <div className="mb-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Video className="size-5 text-brand" />
              <h3 className="font-black">{t("lessonMediaTitle")}</h3>
            </div>
            <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-black text-muted-foreground">
              {lesson.videos.length}
            </span>
          </div>

          <div className="space-y-2">
            {lesson.videos.map((video) => (
              <div key={video.id} className="flex flex-col gap-3 rounded-xl bg-background p-3 ring-1 ring-border sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-black">{video.instructor.name}</p>
                    {video.isDefault && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-success/10 px-2 py-1 text-[10px] font-black text-success">
                        <CheckCircle2 className="size-3" />{t("defaultVideo")}
                      </span>
                    )}
                  </div>
                  <p dir="ltr" className="mt-1 truncate font-mono text-xs text-muted-foreground">{video.youtubeVideoId}</p>
                </div>

                <div className="flex items-center gap-1">
                  {!video.isDefault && (
                    <form action={setDefaultLessonVideo}>
                      <input type="hidden" name="videoId" value={video.id} />
                      <Button type="submit" size="sm" variant="ghost" color="brand" title={t("setDefault")}>
                        <Star className="size-4" />{t("setDefault")}
                      </Button>
                    </form>
                  )}
                  <form action={deleteLessonVideo}>
                    <input type="hidden" name="videoId" value={video.id} />
                    <Button type="submit" size="icon-sm" variant="ghost" color="destructive" title={t("removeVideo")}>
                      <Trash2 className="size-4" />
                    </Button>
                  </form>
                </div>
              </div>
            ))}

            {lesson.videos.length === 0 && (
              <div className="rounded-xl border border-dashed border-border p-5 text-center text-sm text-muted-foreground">
                {t("noLessonVideos")}
              </div>
            )}
          </div>
        </section>

        <section className="rounded-2xl bg-brand/[0.045] p-4 ring-1 ring-brand/15">
          <div className="mb-4 flex items-center gap-2">
            <Plus className="size-4 text-brand" />
            <h3 className="font-black">{t("addVideoForTeacher")}</h3>
          </div>

          {instructors.length > 0 ? (
            <form action={saveLessonVideo} className="grid gap-4 sm:grid-cols-2">
              <input type="hidden" name="lessonId" value={lesson.id} />
              <label className="grid gap-2 text-sm font-bold">
                {t("instructorName")}
                <select name="instructorId" required>
                  {instructors.map((instructor) => (
                    <option key={instructor.id} value={instructor.id}>{instructor.name}</option>
                  ))}
                </select>
              </label>
              <label className="grid gap-2 text-sm font-bold">
                {t("youtubeVideo")}
                <input name="youtube" required dir="ltr" placeholder={t("youtubeVideoPlaceholder")} />
              </label>
              <Button type="submit" color="brand" className="sm:col-span-2">
                <Video className="size-4" />{t("saveVideo")}
              </Button>
            </form>
          ) : (
            <div className="grid gap-3 text-center">
              <p className="text-sm font-bold text-muted-foreground">{t("noInstructorsForSubject", { subject: subjectLabel })}</p>
            </div>
          )}
        </section>

        <section className="border-t border-border pt-4">
          <form action={deleteLesson}>
            <input type="hidden" name="lessonId" value={lesson.id} />
            <HoldToConfirmButton label={t("holdToDelete")} holdingLabel={t("keepHolding")} />
          </form>
        </section>
      </div>
    </AdminModal>
  );
}
