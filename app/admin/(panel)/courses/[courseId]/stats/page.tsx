import { getTranslations } from "next-intl/server";
import { getLocale } from "next-intl/server";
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
  const [t, courseT, locale, course] = await Promise.all([
    getTranslations("Admin"),
    getTranslations("MyContent"),
    getLocale(),
    prisma.availableCourses.findUnique({ where: { id: courseId }, select: { id: true, shortCode: true, startingDate: true, endingDate: true, isActive: true } }),
  ]);
  if (!course) notFound();

  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const fourteenDaysAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);
  const [students, downloads, tests, completedTests, studentQuestions, bankQuestions, lessons, explanations, recentTests, previousTests, recentLessonCompletions, recentDownloads, averageScore] = await Promise.all([
    prisma.activatedCourses.count({ where: { courseId, isActive: true, user: { isAdmin: false, permissions: "0" } } }),
    prisma.bookDownload.count({ where: { book: { courseId }, status: "success", user: { isAdmin: false, permissions: "0" } } }),
    prisma.trainingTest.count({ where: { courseId } }),
    prisma.trainingTest.count({ where: { courseId, status: "completed" } }),
    prisma.lessonQuestion.count({ where: { lesson: { section: { curriculum: { courseId } } } } }),
    prisma.practiceQuestion.count({ where: { lesson: { section: { curriculum: { courseId } } }, isActive: true } }),
    prisma.lesson.count({ where: { section: { curriculum: { courseId, hasLessons: true } } } }),
    prisma.lessonVideo.count({ where: { lesson: { section: { curriculum: { courseId, hasExplanations: true } } } } }),
    prisma.trainingTest.findMany({ where: { courseId, status: "completed", completedAt: { gte: sevenDaysAgo } }, select: { userId: true, completedAt: true, scorePercent: true }, orderBy: { completedAt: "asc" }, take: 10_000 }),
    prisma.trainingTest.count({ where: { courseId, status: "completed", completedAt: { gte: fourteenDaysAgo, lt: sevenDaysAgo } } }),
    prisma.lessonProgress.count({ where: { isCompleted: true, completedAt: { gte: sevenDaysAgo }, lesson: { section: { curriculum: { courseId, hasLessons: true } } } } }),
    prisma.bookDownload.count({ where: { book: { courseId }, status: "success", createdAt: { gte: sevenDaysAgo }, user: { isAdmin: false, permissions: "0" } } }),
    prisma.trainingTest.aggregate({ where: { courseId, status: "completed", scorePercent: { not: null } }, _avg: { scorePercent: true } }),
  ]);

  const dayKey = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
  const testCounts = new Map<string, number>();
  for (const test of recentTests) if (test.completedAt) {
    const key = dayKey(test.completedAt);
    testCounts.set(key, (testCounts.get(key) ?? 0) + 1);
  }
  const chartDays = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(sevenDaysAgo);
    date.setDate(date.getDate() + index + 1);
    const key = dayKey(date);
    return { key, label: new Intl.DateTimeFormat(locale, { timeZone: "Asia/Riyadh", weekday: "short" }).format(date), count: testCounts.get(key) ?? 0 };
  });
  const chartMax = Math.max(1, ...chartDays.map((day) => day.count));
  const recentLearners = new Set(recentTests.map((test) => test.userId)).size;
  const averageRecentScore = recentTests.filter((test) => test.scorePercent !== null).length
    ? recentTests.reduce((total, test) => total + (test.scorePercent ?? 0), 0) / recentTests.filter((test) => test.scorePercent !== null).length
    : null;
  const averageAllScore = averageScore._avg.scorePercent;
  const scoreLabel = (value: number | null) => value === null ? "—" : `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value)}%`;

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
    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label={locale === "ar" ? "ملخص النشاط الأخير" : "Recent activity summary"}>
      {[
        [locale === "ar" ? "اختبارات مكتملة · آخر 7 أيام" : "Completed tests · last 7 days", recentTests.length],
        [locale === "ar" ? "طلاب أكملوا اختباراً" : "Students who completed a test", recentLearners],
        [locale === "ar" ? "متوسط الدرجة · آخر 7 أيام" : "Average score · last 7 days", scoreLabel(averageRecentScore)],
        [locale === "ar" ? "متوسط الدرجة العام" : "Overall average score", scoreLabel(averageAllScore)],
        [locale === "ar" ? "دروس مكتملة · آخر 7 أيام" : "Lessons completed · last 7 days", recentLessonCompletions],
        [locale === "ar" ? "تنزيلات ناجحة · آخر 7 أيام" : "Successful downloads · last 7 days", recentDownloads],
        [locale === "ar" ? "مقارنة الاختبارات بالأسبوع السابق" : "Tests vs previous 7 days", `${recentTests.length} / ${previousTests}`],
      ].map(([label, value]) => <article key={String(label)} className="rounded-2xl border border-border bg-card p-5"><p className="text-sm font-black text-muted-foreground">{label}</p><p className="mt-2 text-3xl font-black text-foreground tabular-nums">{value}</p></article>)}
    </section>
    <section className="rounded-2xl border border-border bg-card p-5">
      <div className="mb-5"><h2 className="font-black">{locale === "ar" ? "الاختبارات المكتملة يومياً" : "Completed tests by day"}</h2><p className="mt-1 text-xs text-muted-foreground">{locale === "ar" ? "آخر سبعة أيام بتوقيت الرياض" : "Last seven days, Riyadh time"}</p></div>
      <div className="grid h-48 grid-cols-7 items-end gap-2 sm:gap-4" role="img" aria-label={locale === "ar" ? "مخطط عدد الاختبارات المكتملة خلال آخر سبعة أيام" : "Completed tests during the last seven days"}>
        {chartDays.map((day) => <div key={day.key} className="flex h-full flex-col items-center justify-end gap-2"><span className="text-xs font-bold tabular-nums text-muted-foreground">{day.count}</span><div className="flex w-full flex-1 items-end"><div className="w-full rounded-t-lg bg-brand/75 transition-[height]" style={{ height: `${Math.max(day.count ? 8 : 2, day.count / chartMax * 100)}%` }} /></div><span className="text-[10px] font-semibold text-muted-foreground">{day.label}</span></div>)}
      </div>
      <p className="mt-4 text-xs leading-5 text-muted-foreground">{locale === "ar" ? "المتوسط يعتمد على الاختبارات المكتملة التي لها درجة مسجلة. أعداد الإنجاز تعرض النشاط الفعلي، ويمكن أن يتكرر الطالب في أكثر من اختبار." : "Averages use completed tests with a recorded score. Activity counts reflect actual completions; one student may complete multiple tests."}</p>
    </section>
  </div>;
}
