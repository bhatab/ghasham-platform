import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/components/ui/button";
import { requireAdminCourseAccess } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { getAdminMetadata } from "@/lib/seo";

export async function generateMetadata() { return getAdminMetadata("courseLessonsTitle"); }

export default async function CourseLessonsIndexPage({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  await requireAdminCourseAccess(courseId, { permission: "COURSES_VIEW" });
  const [t, course, curricula] = await Promise.all([
    getTranslations("Admin"),
    prisma.availableCourses.findUnique({ where: { id: courseId }, select: { id: true } }),
    prisma.curriculum.findMany({
      where: { courseId, hasLessons: true },
      orderBy: [{ sortOrder: "asc" }, { subject: "asc" }, { createdAt: "asc" }],
      select: { id: true, groupId: true, name: true, subject: true, isUnified: true, sections: { take: 100, select: { _count: { select: { lessons: true } } } } },
      take: 100,
    }),
  ]);
  if (!course) notFound();

  const groups = new Map<string, typeof curricula>();
  for (const curriculum of curricula) {
    const key = curriculum.isUnified ? curriculum.groupId : curriculum.id;
    const rows = groups.get(key) ?? [];
    rows.push(curriculum);
    groups.set(key, rows);
  }

  return <div className="space-y-6">
    <PageHeader title={t("courseLessonsTitle")} />
    <section className="grid gap-4 lg:grid-cols-2">
      {[...groups.entries()].map(([groupKey, members]) => {
        const representative = members[0];
        if (!representative) return null;
        return <article key={groupKey} className="rounded-2xl border border-border bg-card p-5 shadow-sm">
          <p className="text-lg font-black text-foreground">{representative.name}</p>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {members.map((curriculum) => {
              const lessonCount = curriculum.sections.reduce((sum, section) => sum + section._count.lessons, 0);
              return <Button key={curriculum.id} asChild variant="outline" className="h-auto justify-between px-4 py-3">
                <Link href={`/admin/courses/${courseId}/lessons/${curriculum.id}`}>
                  <span>{t(curriculum.subject)}</span>
                  <span className="text-xs text-muted-foreground">{t("lessonsCount", { count: lessonCount })}</span>
                </Link>
              </Button>;
            })}
          </div>
        </article>;
      })}
      {groups.size === 0 && <div className="col-span-full rounded-2xl border border-dashed border-border bg-card p-10 text-center text-sm font-bold text-muted-foreground">{t("noCurricula")}</div>}
    </section>
  </div>;
}
