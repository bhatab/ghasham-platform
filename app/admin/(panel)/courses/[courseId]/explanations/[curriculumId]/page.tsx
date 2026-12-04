import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { approveOpenCastLessonVideo, deleteLessonVideo, syncOpenCastLessonVideoStatus } from "@/actions/admin/lessons";
import { AdminBackButton } from "@/components/admin/AdminBackButton";
import { AdminModal } from "@/components/admin/AdminModal";
import { HoldToConfirmButton } from "@/components/admin/HoldToConfirmButton";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/components/ui/button";
import { LessonVideoUploadModal } from "@/components/admin/LessonVideoUploadModal";
import { OpenCastPlayer } from "@/components/media/OpenCastPlayer";
import { requireAdminCourseAccess } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { getAdminMetadata } from "@/lib/seo";

export async function generateMetadata() { return getAdminMetadata("courseExplanationsTitle"); }

type T = Awaited<ReturnType<typeof getTranslations>>;
type Instructor = { id: string; name: string };

export default async function CurriculumExplanationsPage({ params }: { params: Promise<{ courseId: string; curriculumId: string }> }) {
  const { courseId, curriculumId } = await params;
  await requireAdminCourseAccess(courseId, { permission: "COURSES_VIEW" });
  const [t, curriculum] = await Promise.all([
    getTranslations("Admin"),
    prisma.curriculum.findFirst({
      where: { id: curriculumId, courseId, hasLessons: true, hasExplanations: true },
      select: {
        id: true, name: true, subject: true,
        sections: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], take: 100, select: { id: true, title: true, lessons: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], take: 250, select: { id: true, title: true, videos: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true, provider: true, opencastEventId: true, status: true, instructorId: true, originalFilePath: true, originalFileName: true, instructor: { select: { name: true } } } } } } } },
      },
    }),
  ]);
  if (!curriculum) notFound();
  const instructors = await prisma.instructor.findMany({ where: { courseId, subject: curriculum.subject, isActive: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true }, take: 100 });

  return <div className="space-y-6">
    <PageHeader title={`${curriculum.name}: ${t(curriculum.subject)}`} actions={<AdminBackButton href={`/admin/courses/${courseId}/explanations`} label={t("backToExplanations")} />} />
    <div className="space-y-4">
      {curriculum.sections.map((section) => <section key={section.id} className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="border-b border-border bg-muted/25 px-5 py-3"><h2 className="font-black">{section.title}</h2></div>
        <div className="divide-y divide-border">
          {section.lessons.map((lesson) => <article key={lesson.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div className="min-w-0"><p className="font-black">{lesson.title}</p><p className="mt-1 text-xs font-bold text-muted-foreground">{t("videoCount", { count: lesson.videos.length })}</p></div>
            <ExplanationReviewModal t={t} lesson={lesson} instructors={instructors} />
          </article>)}
          {section.lessons.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">{t("noLessons")}</p>}
        </div>
      </section>)}
    </div>
  </div>;
}

function ExplanationReviewModal({
  t,
  lesson,
  instructors,
}: {
  t: T;
  lesson: { id: string; title: string; videos: Array<{ id: string; provider: string; opencastEventId: string | null; status: string; instructorId: string; originalFilePath: string | null; originalFileName: string | null; instructor: { name: string } }> };
  instructors: Instructor[];
}) {
  const videoByInstructor = new Map(lesson.videos.map((video) => [video.instructorId, video]));

  return <AdminModal title={`${t("manageExplanations")} — ${lesson.title}`} size="xl" trigger={<Button size="sm" variant="outline">{t("manageExplanations")}</Button>}>
    <div className="overflow-x-auto rounded-2xl border border-border">
      <table className="w-full min-w-[760px] text-sm">
        <thead><tr className="border-b border-border bg-muted/35 text-xs text-muted-foreground"><th className="px-4 py-3 text-start">{t("instructorName")}</th><th className="px-4 py-3 text-start">{t("video")}</th><th className="px-4 py-3 text-start">{t("status")}</th></tr></thead>
        <tbody>
          {instructors.map((instructor) => {
            const video = videoByInstructor.get(instructor.id);
            return <tr key={instructor.id} className="border-b border-border/70 align-top last:border-b-0">
              <td className="px-4 py-4 font-black">{instructor.name}</td>
              <td className="px-4 py-4">
                <div className="flex flex-wrap items-center gap-2">
                <LessonVideoUploadModal lessonId={lesson.id} instructorId={instructor.id} hasVideo={Boolean(video)} />
                {video && <>
                  {video.provider === "opencast" && <AdminModal title={t("previewVideo")} size="xl" trigger={<Button size="sm" variant="outline">{t("previewVideo")}</Button>}><div className="aspect-video overflow-hidden rounded-xl bg-black"><OpenCastPlayer videoId={video.id} lessonId={lesson.id} trackProgress={false} posterTitle={lesson.title} posterSubtitle={instructor.name} /></div></AdminModal>}
                  {video.provider === "opencast" && video.originalFilePath && video.originalFileName && <Button asChild size="sm" variant="outline"><a href={`/api/admin/lesson-videos/${video.id}/original`}><span>{t("downloadOriginalVideo")}</span></a></Button>}
                  <AdminModal title={t("removeVideo")} size="sm" trigger={<Button type="button" size="sm" variant="ghost" color="destructive">{t("delete")}</Button>}><form action={deleteLessonVideo} className="grid gap-4"><input type="hidden" name="videoId" value={video.id} /><HoldToConfirmButton label={t("holdToDelete")} holdingLabel={t("keepHolding")} showIcon={false} /></form></AdminModal>
                </>}
                </div>
              </td>
              <td className="px-4 py-4">
                {video?.provider === "opencast" ? <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-brand/20 bg-brand/10 px-2.5 py-1 text-xs font-bold text-brand">{t(`videoStatus_${video.status}` as never)}</span>
                  {video.status !== "ready" && <form action={syncOpenCastLessonVideoStatus}><input type="hidden" name="videoId" value={video.id} /><Button type="submit" size="sm" variant="outline">{t("refreshVideoStatus")}</Button></form>}
                  {video.status === "waiting_approval" && <form action={approveOpenCastLessonVideo}><input type="hidden" name="videoId" value={video.id} /><Button type="submit" size="sm" color="brand">{t("approveVideo")}</Button></form>}
                </div> : <span className="text-xs text-muted-foreground">—</span>}
              </td>
            </tr>;
          })}
          {instructors.length === 0 && <tr><td colSpan={3} className="p-8 text-center text-sm text-muted-foreground">{t("noInstructorsForSubject", { subject: "" })}</td></tr>}
        </tbody>
      </table>
    </div>
  </AdminModal>;
}
