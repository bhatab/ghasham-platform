import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { OpenCastPlayer } from "@/components/media/OpenCastPlayer";
import { getCurrentUser } from "@/lib/auth";
import { getCourseDisplayName } from "@/lib/course-code";
import { getPrivatePageMetadata } from "@/lib/seo";
import { hasTeacherScope } from "@/lib/teacher-access";
import prisma from "@/lib/prisma";

export async function generateMetadata() {
  const t = await getTranslations("TeacherPortal");
  return getPrivatePageMetadata(t("videos"));
}

export default async function TeacherVideoPage({ params }: { params: Promise<{ videoId: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { videoId } = await params;
  const video = await prisma.lessonVideo.findUnique({
    where: { id: videoId },
    select: {
      id: true, provider: true, status: true, approvedAt: true, opencastEventId: true,
      lesson: { select: { title: true, isVisibleInVideos: true, section: { select: { title: true, curriculum: { select: { name: true, courseId: true, subject: true, course: { select: { shortCode: true, isActive: true } } } } } } } },
    },
  });
  if (!video || video.provider !== "opencast" || video.status !== "ready" || !video.approvedAt || !video.opencastEventId || !video.lesson.isVisibleInVideos || !video.lesson.section.curriculum.course.isActive) notFound();
  const curriculum = video.lesson.section.curriculum;
  if (!await hasTeacherScope(user.phone, curriculum.courseId, curriculum.subject)) notFound();
  const [t, courseT] = await Promise.all([getTranslations("TeacherPortal"), getTranslations("MyContent")]);

  return <main className="mx-auto w-full max-w-5xl space-y-5 px-5 py-10 lg:px-8">
    <Link href="/teacher" className="inline-flex items-center gap-2 text-sm font-bold text-brand hover:underline"><ArrowRight className="size-4 rtl:rotate-0 ltr:rotate-180" />{t("back")}</Link>
    <header className="space-y-1"><p className="text-sm text-muted-foreground">{getCourseDisplayName(curriculum.course.shortCode, (name) => courseT(name))} · {curriculum.name} · {video.lesson.section.title}</p><h1 className="text-2xl font-black sm:text-3xl">{video.lesson.title}</h1></header>
    <OpenCastPlayer videoId={video.id} lessonId={video.id} trackProgress={false} posterTitle={curriculum.name} posterSubtitle={video.lesson.title} />
  </main>;
}
