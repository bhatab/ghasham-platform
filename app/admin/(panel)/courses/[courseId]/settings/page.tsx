import { Trash2 } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { deleteCourse, updateCourse } from "@/actions/admin/courses/write";
import { AdminModal } from "@/components/admin/AdminModal";
import AdminExamScheduleFields from "@/components/admin/AdminExamScheduleFields";
import { HoldToConfirmButton } from "@/components/admin/HoldToConfirmButton";
import { PageHeader } from "@/components/admin/PageHeader";
import { PermissionGuard } from "@/components/admin/PermissionGuard";
import { Button } from "@/components/ui/Button";
import { requireAdminCourseAccess } from "@/lib/admin";
import { getCourseDisplayName } from "@/lib/course-code";
import prisma from "@/lib/prisma";
import { getAdminMetadata } from "@/lib/seo";

export async function generateMetadata() { return getAdminMetadata("courseSettingsTitle"); }

export default async function CourseSettingsPage({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  await requireAdminCourseAccess(courseId, { permission: "COURSES_VIEW" });
  const [t, courseT, course] = await Promise.all([
    getTranslations("Admin"),
    getTranslations("MyContent"),
    prisma.availableCourses.findUnique({
      where: { id: courseId },
      select: {
        id: true,
        shortCode: true,
        startingDate: true,
        endingDate: true,
        examScheduleIsApproximate: true,
        periodOneApproxExamDate: true,
        periodOneExamWindowStart: true,
        periodOneExamWindowEnd: true,
        periodTwoApproxExamDate: true,
        periodTwoExamWindowStart: true,
        periodTwoExamWindowEnd: true,
        isActive: true,
      },
    }),
  ]);
  if (!course) notFound();

  const contentDisplayName = getCourseDisplayName(course.shortCode, (key) => courseT(key));
  const examType = course.shortCode.slice(0, 1).toLowerCase();
  const scheduleType = course.shortCode.slice(1, 2).toLowerCase();
  const year = course.shortCode.slice(2);

  return (
    <div className="space-y-6">
      <PageHeader title={t("contentSettingsTitle")} description={contentDisplayName} />

      <PermissionGuard permission="COURSES_EDIT">
        <section className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">
          <form action={updateCourse} className="grid max-w-3xl gap-4 sm:grid-cols-3">
            <input type="hidden" name="courseId" value={course.id} />
            <label className="grid gap-2 text-sm font-bold">{t("contentType")}<select name="examType" defaultValue={examType}><option value="a">{t("tahsili")}</option><option value="e">SAAT</option></select></label>
            <label className="grid gap-2 text-sm font-bold">{t("contentSchedule")}<select name="scheduleType" defaultValue={scheduleType}><option value="n">{t("regular")}</option><option value="e">{t("early")}</option></select></label>
            <label className="grid gap-2 text-sm font-bold">{t("year")}<input name="year" type="number" min="2000" max="2999" required defaultValue={year} /></label>
            <label className="grid gap-2 text-sm font-bold"><span>{t("startDate")}</span><input name="startingDate" type="date" defaultValue={course.startingDate.toISOString().slice(0, 10)} /></label>
            <label className="grid gap-2 text-sm font-bold"><span>{t("endDate")}</span><input name="endingDate" type="date" defaultValue={course.endingDate.toISOString().slice(0, 10)} /></label>

            <AdminExamScheduleFields
              approximate={course.examScheduleIsApproximate}
              periodOneApproxDate={course.periodOneApproxExamDate?.toISOString().slice(0, 10) ?? ""}
              periodTwoApproxDate={course.periodTwoApproxExamDate?.toISOString().slice(0, 10) ?? ""}
              periodOneStart={course.periodOneExamWindowStart?.toISOString().slice(0, 10) ?? ""}
              periodOneEnd={course.periodOneExamWindowEnd?.toISOString().slice(0, 10) ?? ""}
              periodTwoStart={course.periodTwoExamWindowStart?.toISOString().slice(0, 10) ?? ""}
              periodTwoEnd={course.periodTwoExamWindowEnd?.toISOString().slice(0, 10) ?? ""}
              labels={{
                title: t("examScheduleTitle"),
                approximateToggle: t("examScheduleApproximateToggle"),
                approximateToggleHint: t("examScheduleApproximateToggleHint"),
                officialHint: t("examScheduleOfficialHint"),
                approximateHint: t("examScheduleApproximateHint"),
                periodOne: t("periodOneLabel"),
                periodTwo: t("periodTwoLabel"),
                from: t("examWindowFrom"),
                to: t("examWindowTo"),
                approximateDate: t("approximateDateLabel"),
                maxRange: t("examWindowMaxRange"),
              }}
            />

            <label className="admin-choice-card sm:col-span-3 sm:max-w-sm"><input name="isActive" type="checkbox" value="true" defaultChecked={course.isActive} />{t("activeLabel")}</label>
            <Button type="submit" color="brand" className="sm:col-span-3 sm:w-fit">{t("saveChanges")}</Button>
          </form>
        </section>
      </PermissionGuard>

      <PermissionGuard permission="COURSES_DELETE">
        <section className="flex flex-col gap-4 rounded-2xl border border-destructive/25 bg-destructive/[0.04] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div>
            <h2 className="flex items-center gap-2 font-black text-destructive"><Trash2 className="size-5" />{t("deleteEducationalContent")}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{t("deleteCourseWarning")}</p>
          </div>
          <AdminModal title={t("deleteEducationalContent")} size="md" trigger={<Button color="destructive" variant="outline"><Trash2 className="size-4" />{t("delete")}</Button>}>
            <form action={deleteCourse} className="grid gap-4">
              <input type="hidden" name="courseId" value={course.id} />
              <input type="hidden" name="confirmation" value="DELETE" />
              <p className="text-sm leading-6 text-muted-foreground">{t("deleteCourseWarning")}</p>
              <HoldToConfirmButton label={t("holdToDelete")} holdingLabel={t("keepHolding")} />
            </form>
          </AdminModal>
        </section>
      </PermissionGuard>
    </div>
  );
}
