import { Eye, EyeOff, MessageCircleQuestion, Trash2 } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";

import { answerLessonQuestion, deleteLessonQuestion, setLessonQuestionVisibility } from "@/actions/admin/lessons";
import { AdminModal } from "@/components/admin/AdminModal";
import { HoldToConfirmButton } from "@/components/admin/HoldToConfirmButton";
import { PageHeader } from "@/components/admin/PageHeader";
import { PermissionGuard } from "@/components/admin/PermissionGuard";
import { Button } from "@/components/ui/Button";
import { requireAdminCourseAccess } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { getAdminMetadata } from "@/lib/seo";

export async function generateMetadata() { return getAdminMetadata("studentQuestionsTitle"); }

export default async function StudentQuestionsPage({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  await requireAdminCourseAccess(courseId, { permission: "COURSES_VIEW" });
  const [t, locale, questions] = await Promise.all([
    getTranslations("Admin"),
    getLocale(),
    prisma.lessonQuestion.findMany({
      where: { lesson: { section: { curriculum: { courseId } } } },
      orderBy: { createdAt: "desc" },
      take: 200,
      select: {
        id: true,
        content: true,
        isVisible: true,
        createdAt: true,
        user: { select: { firstName: true, lastName: true, phone: true } },
        lesson: { select: { title: true, section: { select: { title: true, curriculum: { select: { name: true } } } } } },
        answer: { select: { content: true, updatedAt: true, author: { select: { firstName: true, lastName: true } } } },
      },
    }),
  ]);
  const formatter = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });

  return (
    <div className="space-y-5">
      <PageHeader title={t("studentQuestionsTitle")} />
      <div className="space-y-3">
        {questions.map((question) => {
          const studentName = [question.user.firstName, question.user.lastName].filter(Boolean).join(" ") || question.user.phone;
          return (
            <article key={question.id} className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-muted-foreground">
                    <span className={`rounded-full px-2.5 py-1 font-black ${question.answer ? "bg-success/10 text-success" : "bg-amber-500/10 text-amber-700 dark:text-amber-300"}`}>{question.answer ? t("answered") : t("unanswered")}</span>
                    <span className={`rounded-full px-2.5 py-1 font-black ${question.isVisible ? "bg-brand/10 text-brand" : "bg-muted text-muted-foreground"}`}>{question.isVisible ? t("visibleToStudents") : t("hiddenFromStudents")}</span>
                    <span>{formatter.format(question.createdAt)}</span>
                  </div>
                  <div className="mt-3 grid gap-1 text-xs text-muted-foreground sm:grid-cols-3">
                    <p><span className="font-black text-foreground">{t("studentName")}:</span> {studentName}</p>
                    <p><span className="font-black text-foreground">{t("curriculumStructure")}:</span> {question.lesson.section.curriculum.name}</p>
                    <p><span className="font-black text-foreground">{t("lessonNameLabel")}:</span> {question.lesson.title}</p>
                  </div>
                  <p className="mt-4 whitespace-pre-wrap text-sm font-bold leading-7 text-foreground">{question.content}</p>
                  {question.answer && <div className="mt-4 rounded-2xl border border-brand/15 bg-brand/[0.04] p-4"><p className="text-xs font-black text-brand">{t("teacherAnswer")} · {[question.answer.author.firstName, question.answer.author.lastName].filter(Boolean).join(" ")}</p><p className="mt-2 whitespace-pre-wrap text-sm leading-7">{question.answer.content}</p></div>}
                </div>

                <PermissionGuard permission="COURSES_EDIT">
                  <div className="flex shrink-0 flex-wrap gap-1">
                    <AdminModal title={t("answerQuestion")} size="lg" trigger={<Button size="sm" color="brand" variant={question.answer ? "outline" : "solid"}><MessageCircleQuestion className="size-4" />{t("answerQuestion")}</Button>}>
                      <form action={answerLessonQuestion} className="grid gap-4">
                        <input type="hidden" name="questionId" value={question.id} />
                        <div className="rounded-xl bg-muted/40 p-4 text-sm leading-7">{question.content}</div>
                        <label className="grid gap-2 text-sm font-bold">{t("teacherAnswer")}<textarea name="content" required rows={1} maxLength={2500} defaultValue={question.answer?.content ?? ""} /></label>
                        <Button type="submit" color="brand">{t("saveAnswer")}</Button>
                      </form>
                    </AdminModal>
                    <form action={setLessonQuestionVisibility}><input type="hidden" name="questionId" value={question.id} /><input type="hidden" name="visible" value={question.isVisible ? "false" : "true"} /><Button type="submit" size="icon-sm" variant="ghost" title={question.isVisible ? t("hideQuestion") : t("showQuestion")}>{question.isVisible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}</Button></form>
                    <AdminModal title={t("deleteQuestion")} size="md" trigger={<Button size="icon-sm" variant="ghost" color="destructive"><Trash2 className="size-4" /></Button>}><form action={deleteLessonQuestion} className="grid gap-4"><input type="hidden" name="questionId" value={question.id} /><HoldToConfirmButton label={t("holdToDelete")} holdingLabel={t("keepHolding")} /></form></AdminModal>
                  </div>
                </PermissionGuard>
              </div>
            </article>
          );
        })}
        {questions.length === 0 && <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center"><MessageCircleQuestion className="mx-auto size-8 text-muted-foreground" /><p className="mt-3 text-sm font-bold text-muted-foreground">{t("noStudentQuestions")}</p></div>}
      </div>
    </div>
  );
}
