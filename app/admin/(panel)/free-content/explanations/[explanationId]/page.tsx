import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { deleteFreeExplanationLesson, saveFreeExplanationLesson } from "@/actions/admin/free-content";
import { AdminBackButton } from "@/components/admin/AdminBackButton";
import { HoldToConfirmButton } from "@/components/admin/HoldToConfirmButton";
import { LessonVideoUploadModal } from "@/components/admin/LessonVideoUploadModal";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/components/ui/button";
import { requireAdminUser } from "@/lib/admin";
import prisma from "@/lib/prisma";

export async function generateMetadata() {
  const t = await getTranslations("AdminFreeContent");
  return { title: t("title") };
}

export default async function FreeExplanationLessonsPage({ params }: { params: Promise<{ explanationId: string }> }) {
  await requireAdminUser({ permission: "COURSES_EDIT" });
  const { explanationId } = await params;
  const [t, explanation] = await Promise.all([
    getTranslations("AdminFreeContent"),
    prisma.freeExplanation.findUnique({ where: { id: explanationId }, include: { lessons: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] } } }),
  ]);
  if (!explanation) notFound();
  return <div className="space-y-6"><PageHeader title={`${explanation.name} · ${t("explanations.manageLessons")}`} actions={<AdminBackButton href="/admin/free-content" label={t("back")} />} />
    <form action={saveFreeExplanationLesson} className="grid gap-3 rounded-2xl border border-border bg-card p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end"><input type="hidden" name="explanationId" value={explanation.id}/><label className="grid gap-2 text-sm font-black">{t("lessons.title")}<input name="title" required maxLength={180} className="h-11 rounded-xl border border-border bg-background px-3"/></label><label className="grid gap-2 text-sm font-black">{t("lessons.description")}<input name="description" maxLength={2000} className="h-11 rounded-xl border border-border bg-background px-3"/></label><Button type="submit" color="brand">{t("lessons.add")}</Button></form>
    <section className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">{explanation.lessons.map((lesson) => <article key={lesson.id} className="flex flex-wrap items-center justify-between gap-4 p-4"><div><p className="font-black">{lesson.title}</p><p className="mt-1 text-xs text-muted-foreground">{lesson.status === "ready" ? t("lessons.videoReady") : t("lessons.videoMissing")}</p></div><div className="flex flex-wrap items-center gap-2"><LessonVideoUploadModal freeExplanationLessonId={lesson.id} hasVideo={Boolean(lesson.opencastEventId)}/><form action={deleteFreeExplanationLesson}><input type="hidden" name="id" value={lesson.id}/><HoldToConfirmButton label={t("delete")} holdingLabel={t("delete")} showIcon={false} className="h-9"/></form></div></article>)}{!explanation.lessons.length && <p className="p-8 text-center text-sm text-muted-foreground">{t("empty")}</p>}</section>
  </div>;
}
