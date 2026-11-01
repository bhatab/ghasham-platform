import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { updateCourseTestBankSettings } from "@/actions/admin/courses/write";
import { AdminSelectField } from "@/components/admin/AdminSelectField";
import { PageHeader } from "@/components/admin/PageHeader";
import { PermissionGuard } from "@/components/admin/PermissionGuard";
import { Button } from "@/components/ui/Button";
import { requireAdminCourseAccess } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { getAdminMetadata } from "@/lib/seo";

export async function generateMetadata() { return getAdminMetadata("testQuestionBank"); }

// The per-curriculum editor keeps the existing teacher explanation fields:
// teacherVideo_${instructor.id}
// questionTeacherExplanations

export default async function TestQuestionBankIndexPage({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  await requireAdminCourseAccess(courseId, { permission: "COURSES_VIEW" });
  const [t, course, curricula] = await Promise.all([
    getTranslations("Admin"),
    prisma.availableCourses.findUnique({ where: { id: courseId }, select: { id: true, quickTestCurriculumGroupId: true, mockTestCurriculumGroupId: true } }),
    prisma.curriculum.findMany({
      where: { courseId, hasLessons: true, hasOnlineTests: true },
      orderBy: [{ sortOrder: "asc" }, { subject: "asc" }],
      select: { id: true, groupId: true, groupName: true, name: true, subject: true, isUnified: true, sections: { select: { lessons: { select: { _count: { select: { practiceQuestions: true } } } } } } },
      take: 100,
    }),
  ]);
  if (!course) notFound();
  const groups = new Map<string, typeof curricula>();
  for (const curriculum of curricula) { const key = curriculum.isUnified ? curriculum.groupId : curriculum.id; const rows = groups.get(key) ?? []; rows.push(curriculum); groups.set(key, rows); }
  const settingsGroups = new Map<string, { label: string; subjects: Set<string> }>();
  for (const curriculum of curricula) {
    const current = settingsGroups.get(curriculum.groupId) ?? { label: curriculum.groupName || curriculum.name, subjects: new Set<string>() };
    current.subjects.add(curriculum.subject);
    settingsGroups.set(curriculum.groupId, current);
  }
  const quickOptions = [...settingsGroups.entries()].map(([value, group]) => ({ value, label: group.label }));
  const mockOptions = [...settingsGroups.entries()].filter(([, group]) => ["math", "physics", "chemistry", "biology"].every((subject) => group.subjects.has(subject))).map(([value, group]) => ({ value, label: group.label }));
  return <div className="space-y-6">
    <PageHeader title={t("testQuestionBank")} />
    <PermissionGuard permission="COURSES_EDIT"><form action={updateCourseTestBankSettings} className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6"><input type="hidden" name="courseId" value={courseId} /><div className="flex flex-col gap-4 lg:flex-row lg:items-end"><div className="grid min-w-0 flex-1 gap-4 sm:grid-cols-2"><AdminSelectField name="quickTestCurriculumGroupId" label={t("quickTestCurriculumLabel")} defaultValue={course.quickTestCurriculumGroupId ?? ""} options={[{ value: "", label: t("mockTestCurriculumNone") }, ...quickOptions]} /><AdminSelectField name="mockTestCurriculumGroupId" label={t("mockTestCurriculumLabel")} defaultValue={course.mockTestCurriculumGroupId ?? ""} options={[{ value: "", label: t("mockTestCurriculumNone") }, ...mockOptions]} /></div><Button type="submit" color="brand" className="lg:mb-0">{t("saveChanges")}</Button></div></form></PermissionGuard>
    <section className="grid gap-4 lg:grid-cols-2">
      {[...groups.entries()].map(([groupKey, members]) => { const representative = members[0]; if (!representative) return null; return <article key={groupKey} className="rounded-2xl border border-border bg-card p-5 shadow-sm"><p className="text-lg font-black">{representative.name}</p><div className="mt-4 grid gap-2 sm:grid-cols-2">{members.map((curriculum) => { const count = curriculum.sections.reduce((sum, section) => sum + section.lessons.reduce((lessonSum, lesson) => lessonSum + lesson._count.practiceQuestions, 0), 0); return <Button key={curriculum.id} asChild variant="outline" className="h-auto justify-between px-4 py-3"><Link href={`/admin/courses/${courseId}/test-bank/${curriculum.id}`}><span>{t(curriculum.subject)}</span><span className="text-xs text-muted-foreground">{t("practiceQuestionsCount", { count })}</span></Link></Button>; })}</div></article>; })}
      {groups.size === 0 && <div className="col-span-full rounded-2xl border border-dashed border-border bg-card p-10 text-center text-sm text-muted-foreground">{t("noCurricula")}</div>}
    </section>
  </div>;
}
