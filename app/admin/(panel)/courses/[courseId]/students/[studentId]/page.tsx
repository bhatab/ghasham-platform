import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { AdminBackButton } from "@/components/admin/AdminBackButton";
import { PageHeader } from "@/components/admin/PageHeader";
import { getDateLocale } from "@/i18n/format";
import { requireAdminCourseAccess } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { getAdminMetadata } from "@/lib/seo";

export async function generateMetadata() { return getAdminMetadata("courseStudentsTitle"); }

export default async function CourseStudentStatsPage({ params }: { params: Promise<{ courseId: string; studentId: string }> }) {
  const { courseId, studentId } = await params;
  await requireAdminCourseAccess(courseId, { anyOf: ["ENROLLMENTS_VIEW", "ENROLLMENTS_EDIT"] });
  const [t, locale, enrollment, student] = await Promise.all([
    getTranslations("Admin"),
    getLocale(),
    prisma.activatedCourses.findUnique({ where: { userId_courseId: { userId: studentId, courseId } }, select: { activatedAt: true, canSubmitQuestions: true, isActive: true } }),
    prisma.user.findFirst({ where: { id: studentId, isAdmin: false, permissions: "0" }, select: { id: true, firstName: true, lastName: true, phone: true } }),
  ]);
  if (!enrollment || !student) notFound();

  const [downloadCount, recentDownloads, testAggregate, recentTests, progressCount, completedProgressCount, recentProgress, questionCount] = await Promise.all([
    prisma.bookDownload.count({ where: { userId: studentId, status: "success", book: { courseId } } }),
    prisma.bookDownload.findMany({ where: { userId: studentId, book: { courseId } }, orderBy: { createdAt: "desc" }, take: 8, select: { id: true, status: true, createdAt: true, completedAt: true, book: { select: { title: true, subject: true } } } }),
    prisma.trainingTest.aggregate({ where: { userId: studentId, courseId }, _count: { id: true }, _sum: { correctCount: true, answeredCount: true }, _avg: { scorePercent: true } }),
    prisma.trainingTest.findMany({ where: { userId: studentId, courseId }, orderBy: { startedAt: "desc" }, take: 8, select: { id: true, title: true, status: true, scorePercent: true, answeredCount: true, questionCount: true, startedAt: true, completedAt: true } }),
    prisma.lessonProgress.count({ where: { userId: studentId, lesson: { section: { curriculum: { courseId } } } } }),
    prisma.lessonProgress.count({ where: { userId: studentId, isCompleted: true, lesson: { section: { curriculum: { courseId } } } } }),
    prisma.lessonProgress.findMany({ where: { userId: studentId, lesson: { section: { curriculum: { courseId } } } }, orderBy: { updatedAt: "desc" }, take: 8, select: { id: true, isCompleted: true, watchedSeconds: true, updatedAt: true, lesson: { select: { title: true, section: { select: { curriculum: { select: { name: true, subject: true } } } } } } } }),
    prisma.lessonQuestion.count({ where: { userId: studentId, lesson: { section: { curriculum: { courseId } } } } }),
  ]);

  const dateFormatter = new Intl.DateTimeFormat(getDateLocale(locale), { dateStyle: "medium", timeStyle: "short" });
  const numberFormatter = new Intl.NumberFormat(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US");
  const studentName = [student.firstName, student.lastName].filter(Boolean).join(" ") || student.phone;
  const averageScore = Math.round(Number(testAggregate._avg.scorePercent ?? 0));
  const answered = testAggregate._sum.answeredCount ?? 0;
  const correct = testAggregate._sum.correctCount ?? 0;
  const accuracy = answered > 0 ? Math.round((correct / answered) * 100) : 0;

  return <div className="space-y-6">
    <PageHeader title={`${t("courseStudentStats")}: ${studentName}`} description={student.phone} actions={<AdminBackButton href={`/admin/courses/${courseId}/students`} label={t("backToCourseStudents")} />} />

    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Stat label={t("successfulBookDownloads")} value={numberFormatter.format(downloadCount)} />
      <Stat label={t("courseTestsCount")} value={numberFormatter.format(testAggregate._count.id)} />
      <Stat label={t("averageTestScore")} value={`${numberFormatter.format(averageScore)}%`} />
      <Stat label={t("answerAccuracy")} value={`${numberFormatter.format(accuracy)}%`} />
      <Stat label={t("completedLessonsCount")} value={`${numberFormatter.format(completedProgressCount)} / ${numberFormatter.format(progressCount)}`} />
      <Stat label={t("studentQuestionsCount")} value={numberFormatter.format(questionCount)} />
      <Stat label={t("activationDate")} value={dateFormatter.format(enrollment.activatedAt)} compact />
      <Stat label={t("questionSending")} value={enrollment.canSubmitQuestions ? t("questionSendingAllowed") : t("questionSendingBlocked")} compact />
    </section>

    <div className="grid gap-5 xl:grid-cols-2">
      <section className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="border-b border-border px-5 py-4"><h2 className="font-black">{t("recentCourseTests")}</h2></div>
        <div className="divide-y divide-border">{recentTests.length ? recentTests.map((test) => <div key={test.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"><div className="min-w-0"><p className="truncate text-sm font-black">{test.title}</p><p className="mt-1 text-xs text-muted-foreground">{dateFormatter.format(test.startedAt)} · {test.answeredCount}/{test.questionCount}</p></div><span className="text-sm font-black tabular-nums">{test.scorePercent == null ? "—" : `${Math.round(test.scorePercent)}%`}</span></div>) : <Empty text={t("noTests")} />}</div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="border-b border-border px-5 py-4"><h2 className="font-black">{t("recentBookDownloads")}</h2></div>
        <div className="divide-y divide-border">{recentDownloads.length ? recentDownloads.map((row) => <div key={row.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"><div className="min-w-0"><p className="truncate text-sm font-black">{row.book.title}</p><p className="mt-1 text-xs text-muted-foreground">{t(row.book.subject)} · {dateFormatter.format(row.createdAt)}</p></div><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${row.status === "success" ? "bg-success/10 text-success" : row.status === "failed" ? "bg-destructive/10 text-destructive" : "bg-muted text-muted-foreground"}`}>{row.status === "success" ? t("downloadSucceeded") : row.status === "failed" ? t("downloadFailed") : t("downloadPending")}</span></div>) : <Empty text={t("noDownloads")} />}</div>
      </section>
    </div>

    <section className="overflow-hidden rounded-2xl border border-border bg-card">
      <div className="border-b border-border px-5 py-4"><h2 className="font-black">{t("recentLessonProgress")}</h2></div>
      <div className="divide-y divide-border">{recentProgress.length ? recentProgress.map((row) => <div key={row.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"><div className="min-w-0"><p className="text-sm font-black">{row.lesson.title}</p><p className="mt-1 text-xs text-muted-foreground">{row.lesson.section.curriculum.name} · {t(row.lesson.section.curriculum.subject)} · {dateFormatter.format(row.updatedAt)}</p></div><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${row.isCompleted ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"}`}>{row.isCompleted ? t("completedLesson") : t("inProgressLesson")}</span></div>) : <Empty text={t("noActivity")} />}</div>
    </section>
  </div>;
}

function Stat({ label, value, compact = false }: { label: string; value: string; compact?: boolean }) {
  return <article className="rounded-2xl border border-border bg-card p-4"><p className="text-xs font-bold text-muted-foreground">{label}</p><p className={`mt-2 font-black text-foreground ${compact ? "text-sm" : "text-2xl"}`}>{value}</p></article>;
}
function Empty({ text }: { text: string }) { return <p className="p-8 text-center text-sm text-muted-foreground">{text}</p>; }
