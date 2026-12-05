import Link from "next/link";
import { ArrowRight, Circle } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";

import { getDateLocale } from "@/i18n/format";
import { LessonCurriculumSidebar } from "@/components/lessons/LessonCurriculumSidebar";
import { LessonPlayerPanel } from "@/components/lessons/LessonPlayerPanel";
import { LessonWorkspace } from "@/components/lessons/LessonWorkspace";
import { LessonQuestions, type LessonQuestionItem } from "@/components/lessons/LessonQuestions";
import { getCurrentUser } from "@/lib/auth";
import { getSelectedCourseForPage } from "@/lib/courses";
import { countEquivalentLessonQuestions } from "@/lib/lesson-question-source";
import { getProtectedBookUrl } from "@/lib/book-files";
import prisma from "@/lib/prisma";
import { getPrivatePageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: { params: Promise<{ curriculumId: string }> }) {
  const { curriculumId } = await params;
  const [curriculum, t] = await Promise.all([
    prisma.curriculum.findUnique({ where: { id: curriculumId }, select: { name: true, subject: true } }),
    getTranslations("Lessons"),
  ]);
  return getPrivatePageMetadata(curriculum ? `${t(curriculum.subject)}: ${curriculum.name}` : t("title"));
}

export default async function LessonViewerPage({
  params,
  searchParams,
}: {
  params: Promise<{ curriculumId: string }>;
  searchParams: Promise<{ lesson?: string }>;
}) {
  const [{ curriculumId }, query, t, locale, user] = await Promise.all([
    params,
    searchParams,
    getTranslations("Lessons"),
    getLocale(),
    getCurrentUser(),
  ]);
  if (!user) redirect("/login");

  const { selectedCourse } = await getSelectedCourseForPage(user);
  if (!selectedCourse) redirect("/my-content");

  const curriculum = await prisma.curriculum.findFirst({
    where: { id: curriculumId, courseId: selectedCourse.id, isVisible: true, hasLessons: true },
    select: { id: true, name: true, subject: true, lessonsSourceId: true, hasOnlineTests: true, hasExplanations: true, hasBooks: true, bookVisible: true, book: { select: { id: true, title: true, filePath: true, isVisible: true } } },
  });
  if (!curriculum) notFound();

  const sections = await prisma.curriculumSection.findMany({
    where: { curriculumId: curriculum.id },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      title: true,
      lessons: {
        where: { isVisibleInVideos: true },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        select: {
          id: true,
          title: true,
          bookPageStart: true,
          bookPageEnd: true,
          progress: {
            where: { userId: user.id },
            take: 1,
            select: { watchedSeconds: true, isCompleted: true },
          },
          videos: {
            where: {
              instructor: { isActive: true },
              OR: [
                { provider: "opencast", status: "ready", approvedAt: { not: null }, opencastEventId: { not: null } },
              ],
            },
            orderBy: [{ isDefault: "desc" }, { sortOrder: "asc" }, { createdAt: "asc" }],
            select: {
              id: true,
              provider: true,
              durationSeconds: true,
              updatedAt: true,
              instructorId: true,
              isDefault: true,
              instructor: { select: { name: true } },
            },
          },
        },
      },
    },
  });

  const allLessons = sections.flatMap((section) =>
    section.lessons.map((lesson) => ({ ...lesson, sectionId: section.id, sectionTitle: section.title })),
  );
  const requested = query.lesson ? allLessons.find((lesson) => lesson.id === query.lesson) : null;
  const firstIncomplete = allLessons.find((lesson) => !lesson.progress[0]?.isCompleted);
  const selectedLesson = requested ?? firstIncomplete ?? allLessons[0] ?? null;

  const lessonTestAvailable = selectedLesson
    ? (await countEquivalentLessonQuestions(selectedLesson.id, selectedCourse.id)) > 0
    : false;

  const formatter = new Intl.DateTimeFormat(getDateLocale(locale), { dateStyle: "medium", timeStyle: "short" });
  const questions: LessonQuestionItem[] = selectedLesson
    ? (
        await prisma.lessonQuestion.findMany({
          where: { lessonId: selectedLesson.id, isVisible: true },
          orderBy: { createdAt: "desc" },
          take: 100,
          select: {
            id: true,
            content: true,
            createdAt: true,
            user: { select: { firstName: true, lastName: true } },
            answer: { select: { content: true, createdAt: true } },
          },
        })
      ).map((question) => {
        const studentName =
          [question.user.firstName, question.user.lastName].filter(Boolean).join(" ").trim() ||
          t("studentFallback");
        return {
          id: question.id,
          content: question.content,
          createdAt: formatter.format(question.createdAt),
          studentName,
          answer: question.answer
            ? { content: question.answer.content, createdAt: formatter.format(question.answer.createdAt) }
            : null,
        };
      })
    : [];

  return (
    <main className="min-h-[calc(100vh-80px)] bg-background">
      <section className="mx-auto w-full max-w-[1600px] px-4 py-6 sm:px-5 lg:px-8 lg:py-8">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-black sm:text-3xl">{t("title")}</h1>
            <p className="mt-1 truncate text-sm font-bold text-muted-foreground">{t(curriculum.subject)}: {curriculum.name}</p>
          </div>
          <Link
            href="/lessons"
            className="inline-flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-2 text-sm font-bold transition-all hover:-translate-y-0.5 hover:bg-muted hover:shadow-sm"
          >
            <ArrowRight className="size-4 rtl:rotate-0 ltr:rotate-180" />
            {t("backToLessons")}
          </Link>
        </div>

        {selectedLesson ? (
          <LessonWorkspace
            book={curriculum.hasBooks && curriculum.bookVisible && curriculum.book?.isVisible && curriculum.book.filePath ? {
              id: curriculum.book.id,
              title: `${t(curriculum.subject)}: ${curriculum.name}`,
              url: getProtectedBookUrl({ id: curriculum.book.id, filePath: curriculum.book.filePath }) ?? "",
              startPage: selectedLesson.bookPageStart,
              endPage: selectedLesson.bookPageEnd,
            } : null}
            player={<div className="min-w-0"><LessonPlayerPanel
                lessonId={selectedLesson.id}
                courseId={selectedCourse.id}
                curriculumName={curriculum.name}
                sectionName={selectedLesson.sectionTitle}
                lessonName={selectedLesson.title}
                bookTitle={curriculum.hasBooks && curriculum.bookVisible && curriculum.book?.isVisible && curriculum.book.filePath ? curriculum.book.title : null}
                bookPageStart={selectedLesson.bookPageStart}
                bookPageEnd={selectedLesson.bookPageEnd}
                videos={(curriculum.hasExplanations ? selectedLesson.videos : []).map((video) => ({
                  id: video.id,
                  provider: video.provider,
                  mediaVideoId: video.provider === "opencast" ? video.id : null,
                  durationSeconds: video.durationSeconds,
                  version: video.updatedAt.toISOString(),
                  instructorId: video.instructorId,
                  instructorName: video.instructor.name,
                  isDefault: video.isDefault,
                }))}
                initiallyCompleted={selectedLesson.progress[0]?.isCompleted ?? false}
                lessonTestAvailable={lessonTestAvailable}
              />
            </div>}
            questions={<LessonQuestions lessonId={selectedLesson.id} questions={questions} canAsk={curriculum.hasExplanations && selectedLesson.videos.length > 0} />}
            sidebar={<LessonCurriculumSidebar
                curriculumId={curriculum.id}
                selectedLessonId={selectedLesson.id}
                sections={sections.map((section) => ({
                  id: section.id,
                  title: section.title,
                  lessons: section.lessons.map((lesson) => ({
                    id: lesson.id,
                    title: lesson.title,
                    completed: lesson.progress[0]?.isCompleted ?? false,
                  })),
                }))}
              />}
          />
        ) : (
          <div className="grid min-h-[55vh] place-items-center rounded-3xl border border-dashed border-border bg-card p-8 text-center">
            <div>
              <Circle className="mx-auto size-10 text-muted-foreground" />
              <p className="mt-4 font-black">{t("noLessonsAvailable")}</p>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
