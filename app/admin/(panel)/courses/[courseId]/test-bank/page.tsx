import type { ReactNode } from "react";
import { Eye, EyeOff, FileImage, FileQuestion, Pencil, PlayCircle, Plus, Trash2 } from "lucide-react";
import { getTranslations } from "next-intl/server";

import {
  createPracticeQuestion,
  deletePracticeQuestion,
  setPracticeQuestionActive,
  updatePracticeQuestion,
} from "@/actions/admin/test-questions";
import { AdminModal } from "@/components/admin/AdminModal";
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
  explanationYoutubeVideoId: string | null;
  difficulty: "easy" | "medium" | "hard";
  isActive: boolean;
  _count: { testItems: number };
};

export default async function TestQuestionBankPage({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  await requireAdminCourseAccess(courseId, { permission: "COURSES_VIEW" });
  const [t, curricula] = await Promise.all([
    getTranslations("Admin"),
    prisma.curriculum.findMany({
      where: { courseId, hasLessons: true },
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
                practiceQuestions: {
                  orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
                  select: {
                    id: true,
                    prompt: true,
                    optionA: true,
                    optionB: true,
                    optionC: true,
                    optionD: true,
                    correctOption: true,
                    imageFileName: true,
                    explanationYoutubeVideoId: true,
                    difficulty: true,
                    isActive: true,
                    _count: { select: { testItems: true } },
                  },
                },
              },
            },
          },
        },
      },
    }),
  ]);

  const totalQuestions = curricula.reduce((sum, curriculum) => sum + curriculum.sections.reduce((sectionSum, section) => sectionSum + section.lessons.reduce((lessonSum, lesson) => lessonSum + lesson.practiceQuestions.length, 0), 0), 0);

  return (
    <div className="space-y-6">
      <PageHeader title={t("testQuestionBank")} />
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
              {curriculum.sections.flatMap((section) => section.lessons.map((lesson) => ({ section, lesson }))).map(({ section, lesson }) => (
                <details key={lesson.id} className="group">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-4 transition hover:bg-muted/20 sm:px-5">
                    <div className="min-w-0"><p className="truncate text-sm font-black">{lesson.title}</p><p className="mt-1 text-xs font-bold text-muted-foreground">{section.title} · {t("practiceQuestionsCount", { count: lesson.practiceQuestions.length })}</p></div>
                    <PermissionGuard permission="COURSES_EDIT">
                      <QuestionModal t={t} lessonId={lesson.id} title={t("addPracticeQuestion")} trigger={<Button size="sm" color="brand"><Plus className="size-4" />{t("addPracticeQuestion")}</Button>} />
                    </PermissionGuard>
                  </summary>

                  <div className="border-t border-border bg-muted/10 p-3 sm:p-4">
                    <div className="grid gap-3">
                      {lesson.practiceQuestions.map((question, index) => (
                        <QuestionCard key={question.id} question={question as QuestionRow} index={index} t={t} />
                      ))}
                      {lesson.practiceQuestions.length === 0 && <div className="rounded-xl border border-dashed border-border bg-card p-6 text-center text-sm font-bold text-muted-foreground">{t("noPracticeQuestions")}</div>}
                    </div>
                  </div>
                </details>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

function QuestionCard({ question, index, t }: { question: QuestionRow; index: number; t: Translator }) {
  const options = [question.optionA, question.optionB, question.optionC, question.optionD];
  return (
    <article className={`rounded-2xl border bg-card p-4 ${question.isActive ? "border-border" : "border-border opacity-60"}`}>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-black text-muted-foreground">
            <span className="rounded-full bg-brand/10 px-2.5 py-1 text-brand">#{index + 1}</span>
            <span>{t(`questionDifficulty.${question.difficulty}`)}</span>
            {question.imageFileName && <span className="inline-flex items-center gap-1"><FileImage className="size-3.5" />{t("questionHasImage")}</span>}
            {question.explanationYoutubeVideoId && <span className="inline-flex items-center gap-1"><PlayCircle className="size-3.5" />{t("questionHasExplanation")}</span>}
            {question._count.testItems > 0 && <span>{t("usedInTests", { count: question._count.testItems })}</span>}
          </div>
          <p className="mt-3 whitespace-pre-wrap text-sm font-black leading-7">{question.prompt}</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {options.map((option, optionIndex) => <div key={optionIndex} className={`rounded-xl border px-3 py-2 text-xs font-bold ${question.correctOption === optionIndex ? "border-success/30 bg-success/10 text-success" : "border-border bg-background"}`}><span className="me-2 font-black">{String.fromCharCode(65 + optionIndex)}.</span>{option}</div>)}
          </div>
        </div>

        <PermissionGuard permission="COURSES_EDIT">
          <div className="flex shrink-0 items-center gap-1">
            <QuestionModal t={t} question={question} title={t("editPracticeQuestion")} trigger={<Button size="icon-sm" variant="ghost" title={t("editLabel")}><Pencil className="size-4" /></Button>} />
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

function QuestionModal({ t, lessonId, question, title, trigger }: { t: Translator; lessonId?: string; question?: QuestionRow; title: string; trigger: ReactNode }) {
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
        <label className="grid gap-2 text-sm font-bold">{t("youtubeExplanation")}<input name="youtube" maxLength={500} defaultValue={question?.explanationYoutubeVideoId ?? ""} placeholder="https://youtu.be/..." /></label>
        <Button type="submit" color="brand"><FileQuestion className="size-4" />{question ? t("saveChanges") : t("addPracticeQuestion")}</Button>
      </form>
    </AdminModal>
  );
}
