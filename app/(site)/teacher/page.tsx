import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { BookOpen, Download, Presentation, Video, type LucideIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { PageHeader } from "@/components/admin/PageHeader";
import { getCurrentUser } from "@/lib/auth";
import { getProtectedBookUrl } from "@/lib/book-files";
import { getCourseDisplayName } from "@/lib/course-code";
import { getPrivatePageMetadata } from "@/lib/seo";
import { getTeacherScopes, type TeacherScope } from "@/lib/teacher-access";
import prisma from "@/lib/prisma";

type Resource = {
  id: string;
  courseId: string;
  subject: TeacherScope["subject"];
  title: string;
  href: string;
  context?: string;
  lessonId?: string;
  lessonTitle?: string;
};

export async function generateMetadata() {
  const t = await getTranslations("TeacherPortal");
  return getPrivatePageMetadata(t("title"));
}

export default async function TeacherPortalPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const scopes = await getTeacherScopes(user.phone);
  if (!scopes.length) notFound();

  const [t, subjects, courseT, books, presentations, videos] = await Promise.all([
    getTranslations("TeacherPortal"),
    getTranslations("Books"),
    getTranslations("MyContent"),
    prisma.books.findMany({
      where: {
        OR: scopes.map(({ courseId, subject }) => ({ courseId, subject })),
        isVisible: true, filePath: { not: null },
      },
      orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
      select: { id: true, title: true, filePath: true, courseId: true, subject: true, curriculum: { select: { name: true } } },
    }),
    prisma.lessonPresentation.findMany({
      where: { OR: scopes.map(({ courseId, subject }) => ({ lesson: { section: { curriculum: { courseId, subject } } } })) },
      orderBy: { createdAt: "desc" },
      select: { id: true, title: true, lesson: { select: { id: true, title: true, section: { select: { title: true, curriculum: { select: { name: true, courseId: true, subject: true } } } } } } },
    }),
    prisma.lessonVideo.findMany({
      where: {
        OR: scopes.map(({ courseId, subject }) => ({ lesson: { section: { curriculum: { courseId, subject } } } })),
        provider: "opencast", status: "ready", approvedAt: { not: null }, opencastEventId: { not: null },
        lesson: { isVisibleInVideos: true },
      },
      orderBy: [{ isDefault: "desc" }, { sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true, instructor: { select: { name: true } }, lesson: { select: { id: true, title: true, section: { select: { title: true, curriculum: { select: { name: true, courseId: true, subject: true } } } } } } },
    }),
  ]);

  const presentationResources: Resource[] = presentations.map((item) => ({
    id: item.id,
    courseId: item.lesson.section.curriculum.courseId,
    subject: item.lesson.section.curriculum.subject,
    title: item.title,
    href: `/api/teacher/presentations/${item.id}`,
    context: [item.lesson.section.curriculum.name, item.lesson.section.title].join(" · "),
    lessonId: item.lesson.id,
    lessonTitle: item.lesson.title,
  }));
  const videoResources: Resource[] = videos.map((item) => ({
    id: item.id,
    courseId: item.lesson.section.curriculum.courseId,
    subject: item.lesson.section.curriculum.subject,
    title: item.instructor.name,
    href: `/teacher/videos/${item.id}`,
    context: [item.lesson.section.curriculum.name, item.lesson.section.title].join(" · "),
    lessonId: item.lesson.id,
    lessonTitle: item.lesson.title,
  }));
  const bookResources: Resource[] = books.flatMap((book) => {
    const href = getProtectedBookUrl(book);
    return href ? [{ id: book.id, courseId: book.courseId, subject: book.subject, title: book.title, href, context: book.curriculum?.name }] : [];
  });

  const sections: { key: "presentations" | "videos" | "books"; icon: LucideIcon; resources: Resource[]; download: boolean }[] = [
    { key: "presentations", icon: Presentation, resources: presentationResources, download: true },
    { key: "videos", icon: Video, resources: videoResources, download: false },
    { key: "books", icon: BookOpen, resources: bookResources, download: true },
  ];

  return <main className="mx-auto min-h-[70vh] w-full max-w-7xl space-y-6 px-5 py-10 lg:px-8">
    <PageHeader title={t("title")} />
    <p className="text-sm text-muted-foreground">{t("description")}</p>
    {sections.map(({ key, icon: Icon, resources, download }) => <section key={key} className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      <header className="flex items-center gap-3 border-b border-border bg-muted/20 px-5 py-4">
        <Icon className="size-5 text-brand" aria-hidden="true" />
        <h2 className="text-lg font-black">{t(key)}</h2>
      </header>
      {resources.length ? <div className="space-y-6 p-5">
        {[...new Set(scopes.filter((scope) => resources.some((resource) => resource.courseId === scope.courseId)).map((scope) => scope.courseId))].map((courseId) => {
          const courseScopes = scopes.filter((scope) => scope.courseId === courseId && resources.some((resource) => resource.courseId === courseId && resource.subject === scope.subject));
          return <div key={courseId} className="space-y-3">
            <h3 className="border-b border-border pb-2 text-base font-black">{getCourseDisplayName(courseScopes[0].shortCode, (name) => courseT(name))}</h3>
            <div className="grid gap-4 lg:grid-cols-2">{courseScopes.map((scope) => <div key={`${courseId}:${scope.subject}`} className="rounded-xl border border-border bg-background p-4">
              <h4 className="mb-3 font-black">{subjects(scope.subject)}</h4>
              {(() => {
                const scoped = resources.filter((resource) => resource.courseId === courseId && resource.subject === scope.subject);
                const groups = key === "books" ? [{ id: "books", title: "", items: scoped }] : [...new Set(scoped.map((resource) => resource.lessonId))].map((lessonId) => ({ id: lessonId, title: scoped.find((resource) => resource.lessonId === lessonId)?.lessonTitle ?? "", items: scoped.filter((resource) => resource.lessonId === lessonId) }));
                return <div className="space-y-4">{groups.map((group) => <div key={group.id} className="space-y-2">
                  {group.title && <h5 className="text-sm font-bold">{group.title}</h5>}
                  {group.items.map((resource) => <Link key={resource.id} href={resource.href} className="flex items-center justify-between gap-3 rounded-xl border border-border p-3 text-sm transition hover:border-brand/40 hover:bg-brand/5">
                    <span className="min-w-0"><span className="block font-bold">{resource.title}</span>{resource.context && <span className="mt-1 block text-xs text-muted-foreground">{resource.context}</span>}</span>
                    {download ? <Download className="size-4 shrink-0 text-brand" aria-hidden="true" /> : <Video className="size-4 shrink-0 text-brand" aria-hidden="true" />}
                  </Link>)}
                </div>)}</div>;
              })()}
            </div>)}</div>
          </div>;
        })}
      </div> : <p className="p-8 text-center text-sm text-muted-foreground">{t(`${key}Empty`)}</p>}
    </section>)}
  </main>;
}
