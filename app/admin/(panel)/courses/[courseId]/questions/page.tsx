import Link from "next/link";
import { MessageCircleQuestion } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";

import type { Prisma } from "@/app/generated/prisma/client";
import { setCourseQuestionPermission } from "@/actions/admin/enrollments/write";
import { answerLessonQuestion, deleteLessonQuestion, setLessonQuestionVisibility } from "@/actions/admin/lessons";
import { AdminActionsMenu } from "@/components/admin/AdminActionsMenu";
import { AdminListFilters } from "@/components/admin/AdminListFilters";
import { AdminModal } from "@/components/admin/AdminModal";
import { AdminPagination } from "@/components/admin/AdminPagination";
import { HoldToConfirmButton } from "@/components/admin/HoldToConfirmButton";
import { PageHeader } from "@/components/admin/PageHeader";
import { PermissionGuard } from "@/components/admin/PermissionGuard";
import { Button } from "@/components/ui/button";
import { getDateLocale } from "@/i18n/format";
import { requireAdminCourseAccess } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { getAdminMetadata } from "@/lib/seo";

export async function generateMetadata() { return getAdminMetadata("studentQuestionsTitle"); }

export default async function StudentQuestionsPage({ params, searchParams }: { params: Promise<{ courseId: string }>; searchParams: Promise<{ page?: string; q?: string; status?: string; visibility?: string; lessonId?: string }> }) {
  const { courseId } = await params;
  const { page: pageParam = "1", q = "", status = "all", visibility = "all", lessonId = "" } = await searchParams;
  await requireAdminCourseAccess(courseId, { permission: "COURSES_VIEW" });
  const pageSize = 25;
  const requestedPage = Number.parseInt(pageParam, 10);
  const page = Number.isFinite(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const normalizedQuery = q.trim().slice(0, 100);
  const where: Prisma.LessonQuestionWhereInput = {
    lesson: { section: { curriculum: { courseId } }, ...(lessonId ? { id: lessonId.slice(0, 191) } : {}) },
    ...(status === "answered" ? { answer: { isNot: null } } : status === "unanswered" ? { answer: null } : {}),
    ...(visibility === "visible" ? { isVisible: true } : visibility === "hidden" ? { isVisible: false } : {}),
    ...(normalizedQuery ? { OR: [
      { content: { contains: normalizedQuery } },
      { user: { phone: { contains: normalizedQuery } } },
      { user: { firstName: { contains: normalizedQuery } } },
      { user: { lastName: { contains: normalizedQuery } } },
      { lesson: { title: { contains: normalizedQuery } } },
      { lesson: { section: { title: { contains: normalizedQuery } } } },
      { lesson: { section: { curriculum: { name: { contains: normalizedQuery } } } } },
    ] } : {}),
  };
  const [t, locale, questions, totalQuestions] = await Promise.all([
    getTranslations("Admin"),
    getLocale(),
    prisma.lessonQuestion.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true, content: true, isVisible: true, createdAt: true,
        user: { select: { id: true, firstName: true, lastName: true, phone: true, activatedCourses: { where: { courseId }, take: 1, select: { id: true, canSubmitQuestions: true } } } },
        lesson: { select: { title: true, section: { select: { title: true, curriculum: { select: { name: true, subject: true } } } } } },
        answer: { select: { content: true, updatedAt: true, author: { select: { firstName: true, lastName: true } } } },
      },
    }),
    prisma.lessonQuestion.count({ where }),
  ]);
  const formatter = new Intl.DateTimeFormat(getDateLocale(locale), { dateStyle: "medium", timeStyle: "short" });
  const baseQuery = new URLSearchParams({ ...(lessonId ? { lessonId } : {}), ...(q ? { q } : {}), ...(status !== "all" ? { status } : {}), ...(visibility !== "all" ? { visibility } : {}) });

  return <div className="space-y-5">
    <PageHeader title={t("studentQuestionsTitle")} />
    <AdminListFilters query={q} placeholder={t("searchStudentQuestions")} filters={[
      { name: "status", label: t("answerStatus"), value: status, options: [{ value: "all", label: t("all") }, { value: "answered", label: t("answered") }, { value: "unanswered", label: t("unanswered") }] },
      { name: "visibility", label: t("visibility"), value: visibility, options: [{ value: "all", label: t("all") }, { value: "visible", label: t("visible") }, { value: "hidden", label: t("hidden") }] },
    ]} />
    <div className="space-y-3">
      {questions.map((question) => {
        const studentName = [question.user.firstName, question.user.lastName].filter(Boolean).join(" ") || question.user.phone;
        const enrollment = question.user.activatedCourses[0];
        return <article key={question.id} className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-muted-foreground">
                <span className={`rounded-full px-2.5 py-1 font-black ${question.answer ? "bg-success/10 text-success" : "bg-amber-500/10 text-amber-700 dark:text-amber-300"}`}>{question.answer ? t("answered") : t("unanswered")}</span>
                <span className={`rounded-full px-2.5 py-1 font-black ${question.isVisible ? "bg-brand/10 text-brand" : "bg-muted text-muted-foreground"}`}>{question.isVisible ? t("visibleToStudents") : t("hiddenFromStudents")}</span>
                {enrollment && !enrollment.canSubmitQuestions && <span className="rounded-full bg-destructive/10 px-2.5 py-1 font-black text-destructive">{t("questionSendingBlocked")}</span>}
                <span>{formatter.format(question.createdAt)}</span>
              </div>
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground"><span><b className="text-foreground">{t("studentName")}:</b> {studentName}</span><span><b className="text-foreground">{t("curriculumStructure")}:</b> {question.lesson.section.curriculum.name} — {t(question.lesson.section.curriculum.subject)}</span><span><b className="text-foreground">{t("lessonNameLabel")}:</b> {question.lesson.title}</span></div>
              <p className="mt-4 whitespace-pre-wrap text-sm font-bold leading-7 text-foreground">{question.content}</p>
              {question.answer && <div className="mt-4 rounded-xl border border-brand/15 bg-brand/[0.04] p-4"><p className="text-xs font-black text-brand">{t("teacherAnswer")} · {[question.answer.author.firstName, question.answer.author.lastName].filter(Boolean).join(" ")}</p><p className="mt-2 whitespace-pre-wrap text-sm leading-7">{question.answer.content}</p></div>}
            </div>
            <PermissionGuard permission="COURSES_EDIT"><AdminActionsMenu label={t("actionsColumn")}>
              <Button asChild size="sm" variant="ghost"><Link href={`/admin/students/${question.user.id}`}>{t("openStudent")}</Link></Button>
              <AdminModal title={t("answerQuestion")} size="lg" trigger={<Button size="sm" variant="ghost">{t("answerQuestion")}</Button>}><form action={answerLessonQuestion} className="grid gap-4"><input type="hidden" name="questionId" value={question.id} /><div className="rounded-xl bg-muted/40 p-4 text-sm leading-7">{question.content}</div><label className="grid gap-2 text-sm font-bold"><span>{t("teacherAnswer")}</span><textarea name="content" required rows={1} maxLength={2500} style={{ height: "42px", overflowY: "hidden" }} defaultValue={question.answer?.content ?? ""} /></label><Button type="submit" color="brand">{t("saveAnswer")}</Button></form></AdminModal>
              <form action={setLessonQuestionVisibility}><input type="hidden" name="questionId" value={question.id} /><input type="hidden" name="visible" value={question.isVisible ? "false" : "true"} /><Button type="submit" size="sm" variant="ghost">{question.isVisible ? t("hideQuestion") : t("showQuestion")}</Button></form>
              {enrollment && <form action={setCourseQuestionPermission}><input type="hidden" name="enrollmentId" value={enrollment.id} /><input type="hidden" name="courseId" value={courseId} /><input type="hidden" name="canSubmitQuestions" value={String(!enrollment.canSubmitQuestions)} /><Button type="submit" size="sm" variant="ghost" color={enrollment.canSubmitQuestions ? "destructive" : "brand"}>{enrollment.canSubmitQuestions ? t("blockQuestionSending") : t("allowQuestionSending")}</Button></form>}
              <AdminModal title={t("deleteQuestion")} size="sm" trigger={<Button size="sm" variant="ghost" color="destructive">{t("delete")}</Button>}><form action={deleteLessonQuestion} className="grid gap-4"><input type="hidden" name="questionId" value={question.id} /><HoldToConfirmButton label={t("holdToDelete")} holdingLabel={t("keepHolding")} showIcon={false} /></form></AdminModal>
            </AdminActionsMenu></PermissionGuard>
          </div>
        </article>;
      })}
      {questions.length === 0 && <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center"><MessageCircleQuestion className="mx-auto size-8 text-muted-foreground" /><p className="mt-3 text-sm font-bold text-muted-foreground">{t("noStudentQuestions")}</p></div>}
    </div>
    <AdminPagination page={page} totalPages={Math.max(1, Math.ceil(totalQuestions / pageSize))} baseQuery={baseQuery} ariaLabel={t("studentQuestionsPagination")} previousLabel={t("previous")} nextLabel={t("next")} />
  </div>;
}
