import { X } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { approveOpenCastLessonVideo, approveTeacherExplanation, deleteLessonVideo, rejectTeacherExplanation, saveOpenCastLessonVideo, syncOpenCastLessonVideoStatus } from "@/actions/admin/lessons";
import { AdminBackButton } from "@/components/admin/AdminBackButton";
import { AdminModal } from "@/components/admin/AdminModal";
import { HoldToConfirmButton } from "@/components/admin/HoldToConfirmButton";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/components/ui/button";
import { requireAdminCourseAccess } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { getAdminMetadata } from "@/lib/seo";

export async function generateMetadata() { return getAdminMetadata("courseExplanationsTitle"); }

type T = Awaited<ReturnType<typeof getTranslations>>;
type Instructor = { id: string; name: string };
type Submission = { id: string; lessonId: string; url: string; status: string; identity: { displayName: string } };

export default async function CurriculumExplanationsPage({ params }: { params: Promise<{ courseId: string; curriculumId: string }> }) {
  const { courseId, curriculumId } = await params;
  await requireAdminCourseAccess(courseId, { permission: "COURSES_VIEW" });
  const [t, curriculum] = await Promise.all([
    getTranslations("Admin"),
    prisma.curriculum.findFirst({
      where: { id: curriculumId, courseId, hasLessons: true, hasExplanations: true },
      select: {
        id: true, name: true, subject: true,
        sections: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], take: 100, select: { id: true, title: true, lessons: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], take: 250, select: { id: true, title: true, videos: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true, provider: true, youtubeVideoId: true, opencastEventId: true, status: true, instructorId: true, instructor: { select: { name: true } } } } } } } },
      },
    }),
  ]);
  if (!curriculum) notFound();
  const lessonIds = curriculum.sections.flatMap((section) => section.lessons.map((lesson) => lesson.id));
  const [instructors, submissions] = await Promise.all([
    prisma.instructor.findMany({ where: { courseId, subject: curriculum.subject, isActive: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true }, take: 100 }),
    lessonIds.length ? prisma.telegramTeacherSubmission.findMany({ where: { lessonId: { in: lessonIds }, status: "pending" }, orderBy: { createdAt: "desc" }, select: { id: true, lessonId: true, url: true, status: true, identity: { select: { displayName: true } } }, take: 500 }) : Promise.resolve([]),
  ]);

  return <div className="space-y-6">
    <PageHeader title={`${curriculum.name}: ${t(curriculum.subject)}`} actions={<AdminBackButton href={`/admin/courses/${courseId}/explanations`} label={t("backToExplanations")} />} />
    <div className="space-y-4">
      {curriculum.sections.map((section) => <section key={section.id} className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="border-b border-border bg-muted/25 px-5 py-3"><h2 className="font-black">{section.title}</h2></div>
        <div className="divide-y divide-border">
          {section.lessons.map((lesson) => <article key={lesson.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div className="min-w-0"><p className="font-black">{lesson.title}</p><p className="mt-1 text-xs font-bold text-muted-foreground">{t("videoCount", { count: lesson.videos.length })}</p></div>
            <ExplanationReviewModal t={t} lesson={lesson} instructors={instructors} submissions={submissions.filter((submission) => submission.lessonId === lesson.id)} />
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
  submissions,
}: {
  t: T;
  lesson: { id: string; title: string; videos: Array<{ id: string; provider: string; youtubeVideoId: string | null; opencastEventId: string | null; status: string; instructorId: string; instructor: { name: string } }> };
  instructors: Instructor[];
  submissions: Submission[];
}) {
  const pendingByName = new Map<string, Submission>();
  for (const submission of submissions) if (!pendingByName.has(submission.identity.displayName)) pendingByName.set(submission.identity.displayName, submission);
  const videoByInstructor = new Map(lesson.videos.map((video) => [video.instructorId, video]));

  return <AdminModal title={`${t("manageExplanations")} — ${lesson.title}`} size="xl" trigger={<Button size="sm" variant="outline">{t("manageExplanations")}</Button>}>
    <div className="overflow-x-auto rounded-2xl border border-border">
      <table className="w-full min-w-[760px] text-sm">
        <thead><tr className="border-b border-border bg-muted/35 text-xs text-muted-foreground"><th className="px-4 py-3 text-start">{t("instructorName")}</th><th className="px-4 py-3 text-start">{t("teacherUploadLink")}</th><th className="px-4 py-3 text-start">{t("youtubeVideo")}</th></tr></thead>
        <tbody>
          {instructors.map((instructor) => {
            const submission = pendingByName.get(instructor.name);
            const video = videoByInstructor.get(instructor.id);
            return <tr key={instructor.id} className="border-b border-border/70 align-top last:border-b-0">
              <td className="px-4 py-4 font-black">{instructor.name}</td>
              <td className="px-4 py-4">
                {submission ? <div className="flex items-center gap-2"><a href={submission.url} target="_blank" rel="noreferrer" dir="ltr" className="min-w-0 flex-1 truncate text-xs font-bold text-brand underline-offset-2 hover:underline">{submission.url}</a><RejectSubmission t={t} submissionId={submission.id} /></div> : <span className="text-xs text-muted-foreground">—</span>}
              </td>
              <td className="px-4 py-4">
                <form action={approveTeacherExplanation} className="flex items-center gap-2">
                  <input type="hidden" name="lessonId" value={lesson.id} /><input type="hidden" name="instructorId" value={instructor.id} />{submission && <input type="hidden" name="submissionId" value={submission.id} />}
                  <input name="youtube" required dir="ltr" defaultValue={video?.provider === "youtube" && video.youtubeVideoId ? `https://youtu.be/${video.youtubeVideoId}` : ""} placeholder="https://youtu.be/..." className="min-w-0 flex-1" />
                  <Button type="submit" color="brand" size="sm">{t("save")}</Button>
                  {video && <AdminModal title={t("removeVideo")} size="sm" trigger={<Button type="button" size="sm" variant="ghost" color="destructive">{t("delete")}</Button>}><form action={deleteLessonVideo} className="grid gap-4"><input type="hidden" name="videoId" value={video.id} /><HoldToConfirmButton label={t("holdToDelete")} holdingLabel={t("keepHolding")} showIcon={false} /></form></AdminModal>}
                </form>
                <form action={saveOpenCastLessonVideo} className="mt-3 flex items-center gap-2">
                  <input type="hidden" name="lessonId" value={lesson.id} /><input type="hidden" name="instructorId" value={instructor.id} />
                  <input name="opencastEventId" required dir="ltr" defaultValue={video?.provider === "opencast" ? video.opencastEventId ?? "" : ""} placeholder="OpenCast event UUID (not workflow ID)" aria-label="OpenCast event UUID, not workflow ID" className="min-w-0 flex-1" />
                  <Button type="submit" variant="outline" size="sm">ربط OpenCast</Button>
                </form>
                {video?.provider === "opencast" && <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground" dir="ltr">
                  <span>{video.status}</span>
                  {video.status !== "ready" && <form action={syncOpenCastLessonVideoStatus}><input type="hidden" name="videoId" value={video.id} /><Button type="submit" size="sm" variant="outline">تحديث الحالة</Button></form>}
                  {video.status === "waiting_approval" && <form action={approveOpenCastLessonVideo}><input type="hidden" name="videoId" value={video.id} /><Button type="submit" size="sm" color="brand">اعتماد</Button></form>}
                </div>}
              </td>
            </tr>;
          })}
          {instructors.length === 0 && <tr><td colSpan={3} className="p-8 text-center text-sm text-muted-foreground">{t("noInstructorsForSubject", { subject: "" })}</td></tr>}
        </tbody>
      </table>
    </div>
  </AdminModal>;
}

function RejectSubmission({ t, submissionId }: { t: T; submissionId: string }) {
  return <AdminModal title={t("rejectExplanation")} size="sm" trigger={<Button type="button" size="icon-sm" variant="ghost" color="destructive" title={t("rejectExplanation")}><X className="size-4" /></Button>}>
    <form action={rejectTeacherExplanation} className="grid gap-4">
      <input type="hidden" name="submissionId" value={submissionId} />
      <label className="grid gap-2 text-sm font-bold"><span>{t("rejectionReason")}</span><input name="reason" required maxLength={500} /></label>
      <HoldToConfirmButton label={t("confirmReject")} holdingLabel={t("keepHolding")} showIcon={false} />
    </form>
  </AdminModal>;
}
