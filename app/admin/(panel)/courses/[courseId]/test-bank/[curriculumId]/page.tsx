import type { ReactNode } from "react";
import Link from "next/link";
import { Eye, EyeOff, FileImage, FileQuestion, Pencil, PlayCircle, Plus, Trash2 } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import {
  createPracticeQuestion,
  deletePracticeQuestion,
  setPracticeQuestionActive,
  updatePracticeQuestion,
} from "@/actions/admin/test-questions";
import { AdminBackButton } from "@/components/admin/AdminBackButton";
import { AdminModal } from "@/components/admin/AdminModal";
import { AdminPagination } from "@/components/admin/AdminPagination";
import { HoldToConfirmButton } from "@/components/admin/HoldToConfirmButton";
import { PageHeader } from "@/components/admin/PageHeader";
import { PermissionGuard } from "@/components/admin/PermissionGuard";
import { Button } from "@/components/ui/Button";
import { requireAdminCourseAccess } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { getAdminMetadata } from "@/lib/seo";

export async function generateMetadata() { return getAdminMetadata("testQuestionBank"); }

type Translator = Awaited<ReturnType<typeof getTranslations>>;
type QuestionRow = {
  id: string;
  prompt: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctOption: number;
  imageFileName: string | null;
  explanationVideos: Array<{ instructorId: string; youtubeVideoId: string }>;
  difficulty: "easy" | "medium" | "hard";
  isActive: boolean;
  _count: { testItems: number };
};
type InstructorRow = { id: string; name: string; subject: "math" | "physics" | "chemistry" | "biology" | null };

const QUESTION_PAGE_SIZE = 20;

export default async function TestQuestionBankPage({
  params,
  searchParams,
}: {
  params: Promise<{ courseId: string; curriculumId: string }>;
  searchParams: Promise<{ lesson?: string; questionPage?: string }>;
}) {
  const { courseId, curriculumId } = await params;
  const resolvedSearchParams = await searchParams;
  await requireAdminCourseAccess(courseId, { permission: "COURSES_VIEW" });
  const requestedQuestionPage = Number.parseInt(resolvedSearchParams.questionPage ?? "1", 10);
  const questionPage = Number.isFinite(requestedQuestionPage) && requestedQuestionPage > 0 ? requestedQuestionPage : 1;

  const [t, curricula, instructors, totalQuestions] = await Promise.all([
    getTranslations("Admin"),
    prisma.curriculum.findMany({
      where: { id: curriculumId, courseId, hasLessons: true, hasOnlineTests: true },
      orderBy: [{ sortOrder: "asc" }, { subject: "asc" }],
      select: {
        id: true,
        name: true,
        subject: true,
        sections: {
          orderBy: { sortOrder: "asc" },
          select: {
            id: true,
            title: true,
            lessons: {
              orderBy: { sortOrder: "asc" },
              select: {
                id: true,
                title: true,
                _count: { select: { practiceQuestions: true } },
              },
            },
          },
        },
      },
    }),
    prisma.instructor.findMany({
      where: { courseId, isActive: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true, subject: true },
      take: 200,
    }),
    prisma.practiceQuestion.count({ where: { lesson: { section: { curriculumId } } } }),
  ]);

  if (curricula.length === 0) notFound();

  const lessonContext = new Map<string, { subject: "math" | "physics" | "chemistry" | "biology"; title: string }>();
  for (const curriculum of curricula) {
    for (const section of curriculum.sections) {
      for (const lesson of section.lessons) lessonContext.set(lesson.id, { subject: curriculum.subject, title: lesson.title });
    }
  }
  const selectedLessonId = resolvedSearchParams.lesson && lessonContext.has(resolvedSearchParams.lesson) ? resolvedSearchParams.lesson : null;
  const selectedLesson = selectedLessonId ? lessonContext.get(selectedLessonId) ?? null : null;

  const [selectedQuestions, selectedQuestionCount] = selectedLessonId
    ? await Promise.all([
        prisma.practiceQuestion.findMany({
          where: { lessonId: selectedLessonId },
          orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }, { id: "asc" }],
          skip: (questionPage - 1) * QUESTION_PAGE_SIZE,
          take: QUESTION_PAGE_SIZE,
          select: {
            id: true,
            prompt: true,
            optionA: true,
            optionB: true,
            optionC: true,
            optionD: true,
            correctOption: true,
            imageFileName: true,
            explanationVideos: { select: { instructorId: true, youtubeVideoId: true } },
            difficulty: true,
            isActive: true,
            _count: { select: { testItems: true } },
          },
        }),
        prisma.practiceQuestion.count({ where: { lessonId: selectedLessonId } }),
      ])
    : [[], 0];

  const selectedInstructors = selectedLesson
    ? instructors.filter((item) => item.subject === null || item.subject === selectedLesson.subject) as InstructorRow[]
    : [];

  return (
    <div className="space-y-6">
      <PageHeader title={curricula[0] ? `${curricula[0].name}: ${t(curricula[0].subject)}` : t("testQuestionBank")} actions={<AdminBackButton href={`/admin/courses/${courseId}/test-bank`} label={t("backToTestBank")} />} />
      <div className="rounded-2xl border border-border bg-card p-4 text-sm font-bold text-muted-foreground shadow-sm">
        {t("testQuestionBankHint", { count: totalQuestions })}
      </div>

      <div className="space-y-5">
        {curricula.map((curriculum) => (
          <section key={curriculum.id} className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
            <div className="border-b border-border bg-muted/20 px-4 py-3 sm:px-5">
              <h2 className="text-base font-black text-foreground">{t(curriculum.subject)} · {curriculum.name}</h2>
            </div>
            <div className="divide-y divide-border">
              {curriculum.sections.flatMap((section) => section.lessons.map((lesson) => ({ section, lesson }))).map(({ section, lesson }) => {
                const isSelected = selectedLessonId === lesson.id;
                const lessonInstructors = instructors.filter((item) => item.subject === null || item.subject === curriculum.subject) as InstructorRow[];
                return (
                  <article key={lesson.id} id={`lesson-${lesson.id}`} className="scroll-mt-24">
                    <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-black">{lesson.title}</p>
                        <p className="mt-1 text-xs font-bold text-muted-foreground">{section.title} · {t("practiceQuestionsCount", { count: lesson._count.practiceQuestions })}</p>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <Button asChild size="sm" variant={isSelected ? "outline" : "ghost"}>
                          <Link href={isSelected ? `?` : `?lesson=${encodeURIComponent(lesson.id)}&questionPage=1#lesson-${encodeURIComponent(lesson.id)}`}>
                            {isSelected ? t("closePracticeQuestions") : t("managePracticeQuestions")}
                          </Link>
                        </Button>
                        <PermissionGuard permission="COURSES_EDIT">
                          <QuestionModal t={t} lessonId={lesson.id} instructors={lessonInstructors} title={t("addPracticeQuestion")} trigger={<Button size="sm" color="brand"><Plus className="size-4" />{t("addPracticeQuestion")}</Button>} />
                        </PermissionGuard>
                      </div>
                    </div>

                    {isSelected && (
                      <div className="border-t border-border bg-muted/10 p-3 sm:p-4">
                        <div className="grid gap-3">
                          {selectedQuestions.map((question, index) => (
                            <QuestionCard key={question.id} question={question as QuestionRow} index={(questionPage - 1) * QUESTION_PAGE_SIZE + index} t={t} instructors={selectedInstructors} />
                          ))}
                          {selectedQuestions.length === 0 && <div className="rounded-xl border border-dashed border-border bg-card p-6 text-center text-sm font-bold text-muted-foreground">{t("noPracticeQuestions")}</div>}
                        </div>
                        <div className="mt-4">
                          <AdminPagination
                            page={questionPage}
                            totalPages={Math.max(1, Math.ceil(selectedQuestionCount / QUESTION_PAGE_SIZE))}
                            previousLabel={t("previous")}
                            nextLabel={t("next")}
                            ariaLabel={t("practiceQuestionsPagination")}
                            baseQuery={new URLSearchParams({ lesson: lesson.id })}
                            pageParam="questionPage"
                          />
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

function QuestionCard({ question, index, t, instructors }: { question: QuestionRow; index: number; t: Translator; instructors: InstructorRow[] }) {
  const options = [question.optionA, question.optionB, question.optionC, question.optionD];
  return (
    <article className={`rounded-2xl border bg-card p-4 ${question.isActive ? "border-border" : "border-border opacity-60"}`}>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-black text-muted-foreground">
            <span className="rounded-full bg-brand/10 px-2.5 py-1 text-brand">#{index + 1}</span>
            <span>{t(`questionDifficulty.${question.difficulty}`)}</span>
            {question.imageFileName && <span className="inline-flex items-center gap-1"><FileImage className="size-3.5" />{t("questionHasImage")}</span>}
            {question.explanationVideos.length > 0 && <span className="inline-flex items-center gap-1"><PlayCircle className="size-3.5" />{t("questionHasExplanation")}</span>}
            {question._count.testItems > 0 && <span>{t("usedInTests", { count: question._count.testItems })}</span>}
          </div>
          <p className="mt-3 whitespace-pre-wrap text-sm font-black leading-7">{question.prompt}</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {options.map((option, optionIndex) => <div key={optionIndex} className={`rounded-xl border px-3 py-2 text-xs font-bold ${question.correctOption === optionIndex ? "border-success/30 bg-success/10 text-success" : "border-border bg-background"}`}><span className="me-2 font-black">{String.fromCharCode(65 + optionIndex)}.</span>{option}</div>)}
          </div>
        </div>

        <PermissionGuard permission="COURSES_EDIT">
          <div className="flex shrink-0 items-center gap-1">
            <QuestionModal t={t} question={question} instructors={instructors} title={t("editPracticeQuestion")} trigger={<Button size="icon-sm" variant="ghost" title={t("editLabel")}><Pencil className="size-4" /></Button>} />
            <form action={setPracticeQuestionActive}><input type="hidden" name="questionId" value={question.id} /><input type="hidden" name="active" value={question.isActive ? "false" : "true"} /><Button type="submit" size="icon-sm" variant="ghost" title={question.isActive ? t("hideQuestion") : t("showQuestion")}>{question.isActive ? <EyeOff className="size-4" /> : <Eye className="size-4" />}</Button></form>
            <AdminModal title={t("deletePracticeQuestion")} size="md" trigger={<Button size="icon-sm" variant="ghost" color="destructive"><Trash2 className="size-4" /></Button>}>
              <form action={deletePracticeQuestion} className="grid gap-4"><input type="hidden" name="questionId" value={question.id} /><p className="text-sm leading-6 text-muted-foreground">{question._count.testItems ? t("retireQuestionWarning") : t("deletePracticeQuestionWarning")}</p><HoldToConfirmButton label={t("holdToDelete")} holdingLabel={t("keepHolding")} /></form>
            </AdminModal>
          </div>
        </PermissionGuard>
      </div>
    </article>
  );
}

function QuestionModal({ t, lessonId, question, instructors, title, trigger }: { t: Translator; lessonId?: string; question?: QuestionRow; instructors: InstructorRow[]; title: string; trigger: ReactNode }) {
  const action = question ? updatePracticeQuestion : createPracticeQuestion;
  const options = question ? [question.optionA, question.optionB, question.optionC, question.optionD] : ["", "", "", ""];
  return (
    <AdminModal title={title} size="lg" trigger={trigger}>
      <form action={action} className="grid gap-4">
        {lessonId && <input type="hidden" name="lessonId" value={lessonId} />}
        {question && <input type="hidden" name="questionId" value={question.id} />}
        <label className="grid gap-2 text-sm font-bold">{t("questionPrompt")}<textarea name="prompt" required rows={4} maxLength={20000} defaultValue={question?.prompt ?? ""} placeholder={t("latexQuestionHint")} /></label>
        <div className="grid gap-3 sm:grid-cols-2">
          {options.map((option, index) => <label key={index} className="grid gap-2 text-sm font-bold">{t("questionOption", { letter: String.fromCharCode(65 + index) })}<textarea name={`option${String.fromCharCode(65 + index)}`} required rows={2} maxLength={10000} defaultValue={option} /></label>)}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-2 text-sm font-bold">{t("correctOption")}<select name="correctOption" defaultValue={String(question?.correctOption ?? 0)}>{[0,1,2,3].map((index) => <option key={index} value={index}>{String.fromCharCode(65 + index)}</option>)}</select></label>
          <label className="grid gap-2 text-sm font-bold">{t("questionDifficultyLabel")}<select name="difficulty" defaultValue={question?.difficulty ?? "medium"}><option value="easy">{t("questionDifficulty.easy")}</option><option value="medium">{t("questionDifficulty.medium")}</option><option value="hard">{t("questionDifficulty.hard")}</option></select></label>
        </div>
        <label className="grid gap-2 text-sm font-bold">{t("questionImage")}<input type="file" name="image" accept="image/jpeg,image/png,image/webp,image/gif" /><span className="text-xs font-semibold text-muted-foreground">{t("questionImageHint")}</span></label>
        {question?.imageFileName && <label className="flex items-center gap-2 text-xs font-bold text-muted-foreground"><input type="checkbox" name="removeImage" value="true" className="accent-brand" />{t("removeCurrentImage")} ({question.imageFileName})</label>}
        {instructors.length > 0 && (
          <div className="grid gap-3 rounded-2xl border border-border bg-muted/15 p-4">
            <div><p className="text-sm font-black">{t("questionTeacherExplanations")}</p><p className="mt-1 text-xs font-semibold text-muted-foreground">{t("questionTeacherExplanationsHint")}</p></div>
            <div className="grid gap-3 sm:grid-cols-2">
              {instructors.map((instructor) => (
                <label key={instructor.id} className="grid gap-2 text-sm font-bold">
                  {instructor.name}
                  <input name={`teacherVideo_${instructor.id}`} maxLength={500} defaultValue={question?.explanationVideos.find((video) => video.instructorId === instructor.id)?.youtubeVideoId ?? ""} placeholder="https://youtu.be/..." />
                </label>
              ))}
            </div>
          </div>
        )}
        <Button type="submit" color="brand"><FileQuestion className="size-4" />{question ? t("saveChanges") : t("addPracticeQuestion")}</Button>
      </form>
    </AdminModal>
  );
}
