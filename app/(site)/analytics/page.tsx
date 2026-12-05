import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import {
  ArrowLeft,
  BarChart3,
  Clock3,
  Layers3,
  Target,
  TrendingDown,
  TrendingUp,
  Trophy,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";

import { getNumberLocale } from "@/i18n/format";
import AnalyticsDetailSelectors from "@/components/tests/AnalyticsDetailSelectors";
import AnalyticsRepeatedMistakes from "@/components/tests/AnalyticsRepeatedMistakes";
import { getCurrentUser } from "@/lib/auth";
import { getSelectedCourseForPage } from "@/lib/courses";
import { getTestPrepContentGroups } from "@/lib/test-prep";
import { getPrivatePageMetadata } from "@/lib/seo";
import {
  getStudentAnalytics,
  normalizeAnalyticsRange,
  type AnalyticsRangeDays,
  type LessonPerformance,
  type LessonStatus,
  type SubjectKey,
} from "@/lib/student-analytics";
import { cn } from "@/lib/utils";

type AnalyticsTab = "overview" | "details" | "mistakes";

const RANGES: AnalyticsRangeDays[] = [7, 14, 30, 60];
const SUBJECTS: SubjectKey[] = ["math", "physics", "chemistry", "biology"];

function normalizeTab(value: unknown): AnalyticsTab {
  return value === "details" || value === "mistakes" ? value : "overview";
}

export async function generateMetadata() {
  const t = await getTranslations("Analytics");
  return getPrivatePageMetadata(t("title"));
}

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{
    range?: string;
    tab?: string;
    content?: string;
    detailSubject?: string;
  }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const query = await searchParams;
  const rangeDays = normalizeAnalyticsRange(query.range);
  const tab = normalizeTab(query.tab);
  const [{ selectedCourse }, t, subjectT] = await Promise.all([
    getSelectedCourseForPage(user),
    getTranslations("Analytics"),
    getTranslations("TestPrep.subjects"),
  ]);

  const [analytics, detailContents] = await Promise.all([
    getStudentAnalytics(user.id, selectedCourse?.id ?? null, rangeDays, {
      includeCurricula: tab === "details",
      includeRepeatedQuestionDetails: tab === "mistakes",
    }),
    tab === "details" ? getTestPrepContentGroups(selectedCourse?.id ?? null) : Promise.resolve([]),
  ]);
  const selectedContent = detailContents.find((content) => content.id === query.content) ?? null;
  const selectedDetailSubject = selectedContent?.subjects.find((subject) => subject.key === query.detailSubject) ?? null;
  const selectedCurriculum = selectedDetailSubject
    ? analytics.curricula.find((curriculum) => curriculum.id === selectedDetailSubject.curriculumId) ?? null
    : null;

  const number = new Intl.NumberFormat(getNumberLocale(user.preferredLocale ?? "ar"));
  const subjectLabels = Object.fromEntries(SUBJECTS.map((subject) => [subject, subjectT(subject)])) as Record<SubjectKey, string>;
  const subjectRanking = [...analytics.subjects].sort((a, b) => b.accuracy - a.accuracy || (b.trend ?? -999) - (a.trend ?? -999));

  const href = (nextTab: AnalyticsTab, nextRange = rangeDays) => {
    const params = new URLSearchParams({ range: String(nextRange), tab: nextTab });
    if (nextTab === "details") {
      if (selectedContent) params.set("content", selectedContent.id);
      if (selectedDetailSubject) params.set("detailSubject", selectedDetailSubject.key);
    }
    return `/analytics?${params.toString()}`;
  };

  return (
    <main className="min-h-[calc(100vh-80px)] bg-background">
      <section className="container mx-auto max-w-7xl px-5 py-10 lg:px-8">
        <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <Link href="/tests/training" className="inline-flex items-center gap-1.5 text-sm font-bold text-muted-foreground transition-colors hover:text-brand">
              <ArrowLeft className="size-4 rtl:rotate-180" />
              {t("back")}
            </Link>
            <h1 className="mt-3 text-3xl font-black leading-tight text-foreground">{t("title")}</h1>
          </div>

          <div className="grid grid-cols-4 rounded-xl border border-border bg-card p-1 shadow-sm">
            {RANGES.map((days) => (
              <Link
                key={days}
                href={href(tab, days)}
                className={cn(
                  "rounded-lg px-3 py-2 text-center text-xs font-black transition",
                  days === rangeDays ? "bg-brand text-white" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                {t(`ranges.${days}`)}
              </Link>
            ))}
          </div>
        </div>

        <div className="grid gap-5">
          <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
            <div className="grid grid-cols-3 p-2 sm:px-4">
              {(["overview", "details", "mistakes"] as const).map((value) => (
                <Link
                  key={value}
                  href={href(value)}
                  className={cn(
                    "h-10 min-w-0 rounded-xl px-2 text-center text-xs font-black leading-10 transition sm:text-sm",
                    tab === value ? "bg-brand text-white" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  {t(`tabs.${value}`)}
                </Link>
              ))}
            </div>
          </section>

          {tab === "overview" && (
            !analytics.completedTests ? (
              <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
                <EmptyState title={t("emptyTitle")} body={t("emptyBodyRange", { days: rangeDays })} action={t("startTest")} />
              </section>
            ) : (
              <>
                <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <Metric icon={Target} label={t("accuracy")} value={`${number.format(Math.round(analytics.accuracy))}%`} />
                  <Metric icon={BarChart3} label={t("tests")} value={number.format(analytics.completedTests)} />
                  <Metric icon={Clock3} label={t("avgTime")} value={analytics.averageResponseSeconds === null ? "—" : t("seconds", { value: analytics.averageResponseSeconds })} />
                  <Metric
                    icon={analytics.scoreTrend !== null && analytics.scoreTrend >= 0 ? TrendingUp : TrendingDown}
                    label={t("trendVsPrevious")}
                    value={analytics.scoreTrend === null ? t("needsMore") : `${analytics.scoreTrend >= 0 ? "+" : ""}${analytics.scoreTrend.toFixed(1)} ${t("points")}`}
                  />
                </section>

                <section className="grid gap-5 lg:grid-cols-2">
                  <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
                    <div className="border-b border-border p-4 sm:p-5">
                      <h2 className="text-base font-black sm:text-lg">{t("subjectRanking")}</h2>
                    </div>
                    {subjectRanking.length ? (
                      <div className="divide-y divide-border">
                        {subjectRanking.map((subject, index) => (
                          <div key={subject.subject} className="px-4 py-4 sm:px-5">
                            <div className="flex items-center gap-3">
                              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-xs font-black text-muted-foreground">{number.format(index + 1)}</span>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-3">
                                  <p className="truncate text-sm font-black">{subjectT(subject.subject)}</p>
                                  <div className="flex items-center gap-2">
                                    {subject.trend !== null && (
                                      <span className={cn("text-[11px] font-black", subject.trend > 0 ? "text-emerald-600" : subject.trend < 0 ? "text-destructive" : "text-muted-foreground")}>{subject.trend > 0 ? "+" : ""}{subject.trend.toFixed(1)}</span>
                                    )}
                                    <span className="text-sm font-black tabular-nums">{Math.round(subject.accuracy)}%</span>
                                  </div>
                                </div>
                                <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                                  <div className="h-full rounded-full bg-brand" style={{ width: `${Math.max(0, Math.min(100, subject.accuracy))}%` }} />
                                </div>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : <NoData label={t("notEnoughData")} />}
                  </div>

                  <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
                    <div className="grid divide-y divide-border sm:grid-cols-2 sm:divide-x sm:divide-y-0 rtl:sm:divide-x-reverse">
                      <LessonSpotlight
                        icon={Trophy}
                        title={t("standoutLessons")}
                        lessons={analytics.strengths.slice(0, 5)}
                        empty={t("notEnoughData")}
                        subjectLabels={subjectLabels}
                      />
                      <LessonSpotlight
                        icon={TriangleAlert}
                        title={t("weakLessons")}
                        lessons={analytics.focusLessons.slice(0, 5)}
                        empty={t("notEnoughData")}
                        subjectLabels={subjectLabels}
                      />
                    </div>
                  </div>
                </section>
              </>
            )
          )}

          {tab === "details" && (
            <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
              <AnalyticsDetailSelectors
                rangeDays={rangeDays}
                contents={detailContents.map((content) => ({
                  id: content.id,
                  label: content.name,
                  subjects: content.subjects.map((subject) => ({ key: subject.key, label: subjectT(subject.key) })),
                }))}
                selectedContentId={selectedContent?.id ?? ""}
                selectedSubject={selectedDetailSubject?.key ?? ""}
                contentLabel={t("contentFilter")}
                subjectLabel={t("detailSubjectFilter")}
              />

              {!selectedContent || !selectedDetailSubject ? (
                <div className="grid min-h-64 place-items-center border-t border-border p-6 text-center">
                  <div>
                    <Layers3 className="mx-auto size-8 text-muted-foreground/60" />
                    <p className="mt-3 text-sm font-black text-muted-foreground">{t("detailChoosePrompt")}</p>
                  </div>
                </div>
              ) : selectedCurriculum ? (
                <div className="border-t border-border">
                  <div className="p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-background p-4">
                      <div>
                        <p className="text-xs font-bold text-muted-foreground">{subjectT(selectedCurriculum.subject)}</p>
                        <h2 className="mt-1 text-lg font-black">{selectedContent.name}</h2>
                      </div>
                      <div className="text-end">
                        <p className="text-xs font-bold text-muted-foreground">{t("curriculumPerformance")}</p>
                        <p className="mt-1 text-xl font-black">{selectedCurriculum.status === "insufficient" || selectedCurriculum.accuracy === null ? "—" : `${Math.round(selectedCurriculum.accuracy)}%`}</p>
                      </div>
                    </div>
                  </div>

                  <div className="grid gap-4 px-4 pb-4 sm:px-5 sm:pb-5 xl:grid-cols-2">
                    {selectedCurriculum.sections.map((section) => (
                      <article key={section.id} className="overflow-hidden rounded-2xl border border-border bg-background">
                        <div className="border-b border-border p-4">
                          <div className="flex items-center justify-between gap-3">
                            <h3 className="min-w-0 truncate text-sm font-black sm:text-base">{section.title}</h3>
                            <span className="shrink-0 text-sm font-black">{section.status === "insufficient" || section.accuracy === null ? "—" : `${Math.round(section.accuracy)}%`}</span>
                          </div>
                          {section.accuracy !== null && section.status !== "insufficient" && (
                            <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-brand" style={{ width: `${Math.max(0, Math.min(100, section.accuracy))}%` }} /></div>
                          )}
                        </div>
                        <div className="divide-y divide-border">
                          {section.lessons.map((lesson) => (
                            <div key={lesson.id} className="flex items-center gap-3 px-4 py-3.5">
                              <p className="min-w-0 flex-1 truncate text-sm font-bold">{lesson.title}</p>
                              <StatusBadge status={lesson.status} label={t(`lessonStatus.${lesson.status}`)} />
                              <span className="min-w-12 text-end text-sm font-black">{lesson.status === "insufficient" || lesson.accuracy === null ? "—" : `${Math.round(lesson.accuracy)}%`}</span>
                            </div>
                          ))}
                        </div>
                      </article>
                    ))}
                  </div>
                </div>
              ) : (
                <NoData label={t("notEnoughData")} />
              )}
            </section>
          )}

          {tab === "mistakes" && (
            <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
              <AnalyticsRepeatedMistakes
                rangeDays={rangeDays}
                questions={analytics.repeatedMistakes.map((mistake) => ({
                  questionId: mistake.questionId,
                  prompt: mistake.prompt,
                  options: mistake.options,
                  correctOption: mistake.correctOption,
                  lessonTitle: mistake.lessonTitle,
                  sectionTitle: mistake.sectionTitle,
                  subject: mistake.subject,
                  wrongCount: mistake.wrongCount,
                  imageUrl: mistake.hasImage ? `/api/analytics/questions/${encodeURIComponent(mistake.questionId)}/image` : null,
                }))}
              />
            </section>
          )}
        </div>
      </section>
    </main>
  );
}

function Metric({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return <div className="rounded-2xl border border-border bg-card p-4 shadow-sm"><Icon className="size-5 text-muted-foreground" /><p className="mt-3 text-xs font-bold text-muted-foreground">{label}</p><p className="mt-1 text-xl font-black text-foreground">{value}</p></div>;
}

function LessonSpotlight({
  icon: Icon,
  title,
  lessons,
  empty,
  subjectLabels,
}: {
  icon: LucideIcon;
  title: string;
  lessons: LessonPerformance[];
  empty: string;
  subjectLabels: Record<SubjectKey, string>;
}) {
  return (
    <div className="p-4 sm:p-5">
      <div className="flex items-center gap-2"><Icon className="size-4 text-muted-foreground" /><h2 className="text-sm font-black sm:text-base">{title}</h2></div>
      {lessons.length ? (
        <div className="mt-4 grid gap-2.5">
          {lessons.map((lesson, index) => (
            <div key={lesson.id} className="flex items-center gap-3 rounded-xl bg-muted/40 px-3 py-2.5">
              <span className="text-[11px] font-black text-muted-foreground">{index + 1}</span>
              <div className="min-w-0 flex-1"><p className="truncate text-xs font-black">{lesson.title}</p><p className="mt-0.5 truncate text-[10px] font-bold text-muted-foreground">{subjectLabels[lesson.subject]}</p></div>
              <span className="text-xs font-black">{Math.round(lesson.accuracy)}%</span>
            </div>
          ))}
        </div>
      ) : <p className="mt-4 text-xs font-bold text-muted-foreground">{empty}</p>}
    </div>
  );
}

function StatusBadge({ status, label }: { status: LessonStatus; label: string }) {
  return (
    <span className={cn(
      "rounded-lg px-2.5 py-1 text-[11px] font-black",
      status === "strong"
        ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
        : status === "needs_work"
          ? "bg-red-500/10 text-red-700 dark:text-red-300"
          : status === "steady"
            ? "bg-brand/10 text-brand"
            : "bg-muted text-muted-foreground",
    )}>{label}</span>
  );
}

function NoData({ label, compact = false }: { label: string; compact?: boolean }) {
  return <div className={cn("grid place-items-center text-center text-sm font-bold text-muted-foreground", compact ? "min-h-20" : "min-h-44 p-6")}>{label}</div>;
}

function EmptyState({ title, body, action }: { title: string; body: string; action: string }) {
  return <div className="grid min-h-80 place-items-center p-6 text-center"><div className="max-w-md"><Layers3 className="mx-auto size-10 text-muted-foreground/50" /><h2 className="mt-4 text-lg font-black">{title}</h2><p className="mt-2 text-sm font-semibold leading-7 text-muted-foreground">{body}</p><Link href="/tests/training/new" className="mt-5 inline-flex h-10 items-center justify-center rounded-xl bg-brand px-4 text-sm font-black text-white">{action}</Link></div></div>;
}
