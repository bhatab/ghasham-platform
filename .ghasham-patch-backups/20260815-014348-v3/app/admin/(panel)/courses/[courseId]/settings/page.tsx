import { getAdminMetadata } from "@/lib/seo";
import { Trash2 } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { deleteCourse, updateCourse } from "@/actions/admin/courses/write";
import { PageHeader } from "@/components/admin/PageHeader";
import { PermissionGuard } from "@/components/admin/PermissionGuard";
import { Button } from "@/components/ui/Button";
import { requireAdminCourseAccess } from "@/lib/admin";
import { getCourseDisplayName } from "@/lib/course-code";
import prisma from "@/lib/prisma";


export async function generateMetadata() {
  return getAdminMetadata("courseSettingsTitle");
}

export default async function CourseSettingsPage({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  await requireAdminCourseAccess(courseId, { permission: "COURSES_VIEW" });
  const t = await getTranslations("Admin");
  const courseT = await getTranslations("MyContent");
  const course = await prisma.availableCourses.findUnique({ where: { id: courseId }, select: { id: true, shortCode: true, startingDate: true, endingDate: true, isActive: true } });
  if (!course) notFound();
  const contentDisplayName = getCourseDisplayName(course.shortCode, (key) => courseT(key));
  const examType = course.shortCode.slice(0, 1).toLowerCase();
  const scheduleType = course.shortCode.slice(1, 2).toLowerCase();
  const year = course.shortCode.slice(2);

  return (
    <div className="space-y-7">
      <PageHeader title={t("contentSettingsTitle")} />
      <PermissionGuard permission="COURSES_EDIT">
        <section className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6"><h2 className="text-lg font-black">{contentDisplayName}</h2><form action={updateCourse} className="mt-5 grid max-w-3xl gap-4 sm:grid-cols-3"><input type="hidden" name="courseId" value={course.id} /><label className="grid gap-2 text-sm font-bold">{t("contentType")}<select name="examType" defaultValue={examType}><option value="a">{t("tahsili")}</option><option value="e">SAAT</option></select></label><label className="grid gap-2 text-sm font-bold">{t("contentSchedule")}<select name="scheduleType" defaultValue={scheduleType}><option value="n">{t("regular")}</option><option value="e">{t("early")}</option></select></label><label className="grid gap-2 text-sm font-bold">{t("year")}<input name="year" type="number" min="2000" max="2999" required defaultValue={year} /></label><label className="grid gap-2 text-sm font-bold"><span>{t("startDate")}</span><input name="startingDate" type="date" defaultValue={course.startingDate.toISOString().slice(0, 10)} /></label><label className="grid gap-2 text-sm font-bold"><span>{t("endDate")}</span><input name="endingDate" type="date" defaultValue={course.endingDate.toISOString().slice(0, 10)} /></label><label className="flex items-center gap-2 rounded-xl border border-border p-3 text-sm font-bold sm:col-span-3"><input name="isActive" type="checkbox" value="true" defaultChecked={course.isActive} className="size-4 accent-brand" />{t("activeLabel")}</label><Button type="submit" color="brand" className="sm:col-span-3 sm:w-fit">{t("saveChanges")}</Button></form></section>
      </PermissionGuard>
      <PermissionGuard permission="COURSES_DELETE">
        <section className="rounded-2xl border border-destructive/30 bg-destructive/5 p-5 sm:p-6"><h2 className="flex items-center gap-2 text-lg font-black text-destructive"><Trash2 className="size-5" />{t("deleteEducationalContent")}</h2><form action={deleteCourse} className="mt-5 flex max-w-xl flex-col gap-3 sm:flex-row"><input type="hidden" name="courseId" value={course.id} /><input name="confirmation" dir="ltr" required pattern="DELETE" placeholder={t("typeDeleteToConfirm")} className="flex-1" /><Button type="submit" color="destructive">{t("confirmDelete")}</Button></form></section>
      </PermissionGuard>
    </div>
  );
}
