import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { deleteCourse, updateCourse } from "@/actions/admin/courses/write";
import { AdminDateField } from "@/components/admin/AdminDateField";
import { AdminModal } from "@/components/admin/AdminModal";
import { AdminSelectField } from "@/components/admin/AdminSelectField";
import { AdminToggleField } from "@/components/admin/AdminToggleField";
import AdminExamScheduleFields from "@/components/admin/AdminExamScheduleFields";
import { HoldToConfirmButton } from "@/components/admin/HoldToConfirmButton";
import { PageHeader } from "@/components/admin/PageHeader";
import { PermissionGuard } from "@/components/admin/PermissionGuard";
import { Button } from "@/components/ui/button";
import { requireAdminCourseAccess } from "@/lib/admin";
import { getCourseDisplayName } from "@/lib/course-code";
import prisma from "@/lib/prisma";
import { getAdminMetadata } from "@/lib/seo";

export async function generateMetadata() { return getAdminMetadata("courseSettingsTitle"); }

export default async function CourseSettingsPage({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  await requireAdminCourseAccess(courseId, { permission: "COURSES_VIEW" });
  const [t, courseT, locale, course] = await Promise.all([
    getTranslations("Admin"), getTranslations("MyContent"), getLocale(),
    prisma.availableCourses.findUnique({ where: { id: courseId }, select: {
      id: true, shortCode: true, startingDate: true, endingDate: true, isActive: true,
      examScheduleIsApproximate: true, periodOneApproxExamDate: true, periodOneExamWindowStart: true, periodOneExamWindowEnd: true, periodTwoApproxExamDate: true, periodTwoExamWindowStart: true, periodTwoExamWindowEnd: true,
    } }),
  ]);
  if (!course) notFound();
  const contentDisplayName = getCourseDisplayName(course.shortCode, (key) => courseT(key));
  const examType = course.shortCode.slice(0, 1).toLowerCase(); const scheduleType = course.shortCode.slice(1, 2).toLowerCase(); const year = course.shortCode.slice(2);
  return <div className="space-y-6">
    <PageHeader title={t("contentSettingsTitle")} description={contentDisplayName} />
    <PermissionGuard permission="COURSES_EDIT"><form action={updateCourse} className="space-y-5"><input type="hidden" name="courseId" value={course.id} />
      <section className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6"><h2 className="font-black">{t("generalSettings")}</h2><div className="mt-5 grid gap-4 sm:grid-cols-3">
        <AdminSelectField name="examType" label={t("contentType")} defaultValue={examType} options={[{ value: "a", label: t("tahsili") }, { value: "e", label: "SAAT" }]} />
        <AdminSelectField name="scheduleType" label={t("contentSchedule")} defaultValue={scheduleType} options={[{ value: "n", label: t("regular") }, { value: "e", label: t("early") }]} />
        <label className="grid gap-2 text-sm font-bold"><span>{t("year")}</span><input name="year" type="text" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} required defaultValue={year} dir="ltr" /></label>
        <AdminDateField name="startingDate" label={t("startDate")} defaultValue={course.startingDate.toISOString().slice(0, 10)} locale={locale} />
        <AdminDateField name="endingDate" label={t("endDate")} defaultValue={course.endingDate.toISOString().slice(0, 10)} locale={locale} />
        <AdminToggleField name="isActive" label={t("activeLabel")} defaultChecked={course.isActive} />
      </div></section>

      <section className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6"><h2 className="font-black">{t("testSettings")}</h2><div className="mt-5 grid gap-4 sm:grid-cols-2">
        <AdminExamScheduleFields locale={locale} approximate={course.examScheduleIsApproximate} periodOneApproxDate={course.periodOneApproxExamDate?.toISOString().slice(0, 10) ?? ""} periodTwoApproxDate={course.periodTwoApproxExamDate?.toISOString().slice(0, 10) ?? ""} periodOneStart={course.periodOneExamWindowStart?.toISOString().slice(0, 10) ?? ""} periodOneEnd={course.periodOneExamWindowEnd?.toISOString().slice(0, 10) ?? ""} periodTwoStart={course.periodTwoExamWindowStart?.toISOString().slice(0, 10) ?? ""} periodTwoEnd={course.periodTwoExamWindowEnd?.toISOString().slice(0, 10) ?? ""} labels={{ title: t("examScheduleTitle"), approximateToggle: t("examScheduleApproximateToggle"), approximateToggleHint: "", officialHint: "", approximateHint: "", periodOne: t("periodOneLabel"), periodTwo: t("periodTwoLabel"), from: t("examWindowFrom"), to: t("examWindowTo"), approximateDate: t("approximateDateLabel"), maxRange: "" }} />
      </div></section>
      <Button type="submit" color="brand" className="w-full">{t("saveChanges")}</Button>
    </form></PermissionGuard>

    <PermissionGuard permission="COURSES_DELETE"><section className="flex items-center justify-between gap-4 rounded-2xl border border-destructive/25 bg-destructive/[0.04] p-5 sm:p-6"><h2 className="font-black text-destructive">{t("deleteEducationalContent")}</h2><AdminModal title={t("deleteEducationalContent")} size="md" trigger={<Button color="destructive" variant="outline">{t("delete")}</Button>}><form action={deleteCourse} className="grid gap-4"><input type="hidden" name="courseId" value={course.id} /><input type="hidden" name="confirmation" value="DELETE" /><HoldToConfirmButton label={t("holdToDelete")} holdingLabel={t("keepHolding")} showIcon={false} /></form></AdminModal></section></PermissionGuard>
  </div>;
}
