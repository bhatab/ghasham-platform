import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { OpenCastPlayer } from "@/components/media/OpenCastPlayer";
import prisma from "@/lib/prisma";

export async function generateMetadata() {
  const t = await getTranslations("FreeExplanationLessons");
  return { title: t("pageTitle") };
}

export default async function FreeExplanationGroupPage({ params }: { params: Promise<{ explanationId: string }> }) {
  const { explanationId } = await params;
  const [t, group] = await Promise.all([
    getTranslations("FreeExplanationLessons"),
    prisma.freeExplanation.findFirst({ where: { id: explanationId, isVisible: true }, select: { name: true, lessons: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true, title: true, description: true, status: true, opencastEventId: true } } } }),
  ]);
  if (!group) notFound();
  return <main className="mx-auto max-w-5xl space-y-6 px-4 py-8"><div><h1 className="text-3xl font-black">{group.name}</h1><p className="mt-2 text-sm text-muted-foreground">{t("description")}</p></div><div className="grid gap-6">{group.lessons.map((lesson) => <section key={lesson.id} className="rounded-2xl border border-border bg-card p-4 sm:p-6"><h2 className="mb-3 text-lg font-black">{lesson.title}</h2>{lesson.description && <p className="mb-4 text-sm leading-6 text-muted-foreground">{lesson.description}</p>}{lesson.status === "ready" && lesson.opencastEventId ? <OpenCastPlayer videoId={lesson.id} lessonId={lesson.id} trackProgress={false} posterTitle={group.name} posterSubtitle={lesson.title}/> : <p className="rounded-xl border border-dashed border-border p-5 text-center text-sm text-muted-foreground">{t("videoMissing")}</p>}</section>)}{!group.lessons.length && <p className="rounded-xl border border-dashed border-border p-8 text-center text-muted-foreground">{t("empty")}</p>}</div></main>;
}
