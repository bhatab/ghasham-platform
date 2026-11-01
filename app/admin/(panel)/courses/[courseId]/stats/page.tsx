import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { PageHeader } from "@/components/admin/PageHeader";
import { requireAdminCourseAccess } from "@/lib/admin";
import { getCourseDisplayName } from "@/lib/course-code";
import prisma from "@/lib/prisma";
import { getAdminMetadata } from "@/lib/seo";

export async function generateMetadata() { return getAdminMetadata("courseStatsTitle"); }

export default async function CourseStatsPage({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  await requireAdminCourseAccess(courseId, { permission: "COURSES_VIEW" });
  const [t, courseT, course] = await Promise.all([
    getTranslations("Admin"),
    getTranslations("MyContent"),
    prisma.availableCourses.findUnique({ where: { id: courseId }, select: { id: true, shortCode: true, startingDate: true, endingDate: true, isActive: true } }),
  ]);
  if (!course) notFound();

  const [students, downloads, tests, completedTests, studentQuestions, bankQuestions, lessons, explanations] = await Promise.all([
    prisma.activatedCourses.count({ where: { courseId, isActive: true, user: { isAdmin: false, permissions: "0" } } }),
    prisma.bookDownload.count({ where: { book: { courseId }, status: "success", user: { isAdmin: false, permissions: "0" } } }),
    prisma.trainingTest.count({ where: { courseId } }),
    prisma.trainingTest.count({ where: { courseId, status: "completed" } }),
    prisma.lessonQuestion.count({ where: { lesson: { section: { curriculum: { courseId } } } } }),
    prisma.practiceQuestion.count({ where: { lesson: { section: { curriculum: { courseId } } }, isActive: true } }),
    prisma.lesson.count({ where: { section: { curriculum: { courseId, hasLessons: true } } } }),
    prisma.lessonVideo.count({ where: { lesson: { section: { curriculum: { courseId, hasExplanations: true } } } } }),
  ]);

  const cards = [
    [t("activeStudentsCount"), students],
    [t("bookDownloadsCount"), downloads],
    [t("trainingTestsCount"), tests],
    [t("completedTestsCount"), completedTests],
    [t("studentQuestionsCount"), studentQuestions],
    [t("bankQuestionsCount"), bankQuestions],
    [t("lessonsCountSimple"), lessons],
    [t("explanationsCountSimple"), explanations],
  ] as const;

  return <div className="space-y-6">
    <PageHeader title={t("courseStatsTitle")} />
    <section className="rounded-2xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-lg font-black">{getCourseDisplayName(course.shortCode, (key) => courseT(key))}</p><p className="mt-1 text-sm font-semibold text-muted-foreground">{t("courseStatsPeriod", { start: course.startingDate.toLocaleDateString("ar-SA-u-ca-gregory-nu-latn"), end: course.endingDate.toLocaleDateString("ar-SA-u-ca-gregory-nu-latn") })}</p></div><span className={`rounded-full px-2.5 py-1 text-xs font-black ${course.isActive ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"}`}>{course.isActive ? t("statusActiveMasculine") : t("statusInactiveMasculine")}</span></div>
    </section>
    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map(([label, value]) => <article key={label} className="rounded-2xl border border-border bg-card p-5"><p className="text-sm font-black text-muted-foreground">{label}</p><p className="mt-2 text-3xl font-black text-foreground">{value}</p></article>)}
    </section>
  </div>;
}
