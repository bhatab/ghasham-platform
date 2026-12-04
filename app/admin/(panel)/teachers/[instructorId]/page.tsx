import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { createInstructor, deleteInstructor, updateTeacherIdentity } from "@/actions/admin/lessons";
import { AdminBackButton } from "@/components/admin/AdminBackButton";
import { AdminModal } from "@/components/admin/AdminModal";
import { AdminSelectField } from "@/components/admin/AdminSelectField";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/Input";
import { requireAdminUser } from "@/lib/admin";
import { getCourseDisplayName } from "@/lib/course-code";
import prisma from "@/lib/prisma";
import { getAdminMetadata } from "@/lib/seo";

const subjects = ["math", "physics", "chemistry", "biology"] as const;

export async function generateMetadata() {
  return getAdminMetadata("instructorsTitle");
}

export default async function TeacherDetailsPage({ params }: { params: Promise<{ instructorId: string }> }) {
  await requireAdminUser({ isRootAdmin: true });
  const { instructorId } = await params;
  const leader = await prisma.instructor.findUnique({
    where: { id: instructorId },
    select: { id: true, name: true, phone: true },
  });
  if (!leader) notFound();

  const [t, courseT, assignments, courses] = await Promise.all([
    getTranslations("AdminTeachers"),
    getTranslations("MyContent"),
    prisma.instructor.findMany({
      where: leader.phone ? { phone: leader.phone } : { id: leader.id },
      orderBy: [{ course: { shortCode: "desc" } }, { subject: "asc" }],
      select: { id: true, courseId: true, subject: true, isActive: true, course: { select: { shortCode: true } } },
    }),
    prisma.availableCourses.findMany({
      where: { isActive: true },
      orderBy: { shortCode: "desc" },
      select: { id: true, shortCode: true },
    }),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${t("details")} — ${leader.name}`}
        actions={<AdminBackButton href="/admin/teachers" label={t("back")} />}
      />

      <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
        <div className="border-b border-border px-5 py-4">
          <h2 className="font-black">{t("identity")}</h2>
        </div>
        <form action={updateTeacherIdentity} className="grid gap-4 p-5 sm:grid-cols-2">
          <input type="hidden" name="instructorId" value={leader.id} />
          <label className="grid gap-2 text-sm font-bold">
            {t("name")}
            <Input name="name" defaultValue={leader.name} maxLength={120} required />
          </label>
          <label className="grid gap-2 text-sm font-bold">
            {t("phone")}
            <Input name="phone" type="tel" dir="ltr" defaultValue={leader.phone ?? ""} placeholder="+9665XXXXXXXX" />
          </label>
          <div className="sm:col-span-2">
            <Button type="submit" color="brand">{t("save")}</Button>
          </div>
        </form>
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-black">{t("assignments")}</h2>
          <AdminModal title={t("addAssignment")} size="md" trigger={<Button color="brand">{t("addAssignment")}</Button>}>
            <form action={createInstructor} className="grid gap-4">
              <input type="hidden" name="name" value={leader.name} />
              <input type="hidden" name="phone" value={leader.phone ?? ""} />
              <AdminSelectField
                name="courseId"
                label={t("course")}
                defaultValue={courses[0]?.id ?? ""}
                options={courses.map((course) => ({ value: course.id, label: getCourseDisplayName(course.shortCode, (key) => courseT(key)) }))}
              />
              <AdminSelectField
                name="subject"
                label={t("subject")}
                defaultValue="math"
                options={subjects.map((subject) => ({ value: subject, label: t(subject) }))}
              />
              <Button type="submit" color="brand" disabled={!courses.length}>{t("addAssignment")}</Button>
            </form>
          </AdminModal>
        </div>

        {assignments.length ? (
          <div className="admin-data-table">
            <div className="admin-data-table-header hidden grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,.8fr)_auto] gap-4 px-5 py-3 md:grid">
              <span>{t("course")}</span>
              <span>{t("subject")}</span>
              <span>{t("status")}</span>
              <span>{t("actions")}</span>
            </div>
            <div className="admin-data-table-body divide-y divide-border">
              {assignments.map((item) => (
                <article key={item.id} className="admin-data-table-row grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,.8fr)_auto] gap-4 px-5 py-4 md:items-center">
                  <p data-label={t("course")} className="font-bold">
                    {getCourseDisplayName(item.course.shortCode, (key) => courseT(key))}
                  </p>
                  <p data-label={t("subject")} className="text-sm">
                    {item.subject ? t(item.subject) : "—"}
                  </p>
                  <p data-label={t("status")} className="text-sm">
                    {t(item.isActive ? "active" : "inactive")}
                  </p>
                  <div data-label={t("actions")}>
                    <AdminModal
                      title={t("removeAssignment")}
                      size="sm"
                      trigger={<Button size="sm" variant="outline" color="destructive" className="max-w-full whitespace-normal">{t("removeAssignment")}</Button>}
                    >
                      <form action={deleteInstructor} className="grid gap-4">
                        <input type="hidden" name="instructorId" value={item.id} />
                        <p className="text-sm text-muted-foreground">{t("removeHint")}</p>
                        <Button type="submit" color="destructive">{t("removeAssignment")}</Button>
                      </form>
                    </AdminModal>
                  </div>
                </article>
              ))}
            </div>
          </div>
        ) : (
          <p className="rounded-2xl border border-dashed border-border bg-card p-10 text-center text-sm text-muted-foreground">
            {t("noAssignments")}
          </p>
        )}
      </section>
    </div>
  );
}
