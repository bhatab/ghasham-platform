import { getAdminMetadata } from "@/lib/seo";
import Link from "next/link";
import { Plus } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import type { Prisma } from "@/app/generated/prisma/client";
import { grantCourseEnrollment, setCourseEnrollmentActive } from "@/actions/admin/enrollments/write";
import { AdminActionsMenu } from "@/components/admin/AdminActionsMenu";
import { AdminListFilters } from "@/components/admin/AdminListFilters";
import { AdminModal } from "@/components/admin/AdminModal";
import { PageHeader } from "@/components/admin/PageHeader";
import { PermissionGuard } from "@/components/admin/PermissionGuard";
import { PhoneField } from "@/components/admin/PhoneField";
import { Button } from "@/components/ui/Button";
import { requireAdminCourseAccess } from "@/lib/admin";
import prisma from "@/lib/prisma";


export async function generateMetadata() {
  return getAdminMetadata("courseStudentsTitle");
}

export default async function CourseStudentsPage({
  params,
  searchParams,
}: {
  params: Promise<{ courseId: string }>;
  searchParams: Promise<{ q?: string; status?: string; page?: string }>;
}) {
  const { courseId } = await params;
  const { permissions } = await requireAdminCourseAccess(courseId, {
    anyOf: ["ENROLLMENTS_VIEW", "ENROLLMENTS_EDIT"],
  });
  const [{ q = "", status = "all", page: pageParam = "1" }, t, locale, course] = await Promise.all([
    searchParams,
    getTranslations("Admin"),
    getLocale(),
    prisma.availableCourses.findUnique({ where: { id: courseId }, select: { id: true } }),
  ]);
  if (!course) notFound();

  const page = Math.max(1, Number.parseInt(pageParam, 10) || 1);
  const pageSize = 20;
  const normalizedQuery = q.trim().slice(0, 80);
  const where: Prisma.ActivatedCoursesWhereInput = {
    courseId,
    ...(status === "active" ? { isActive: true } : status === "inactive" ? { isActive: false } : {}),
    user: {
      isAdmin: false,
      permissions: "0",
      ...(normalizedQuery
        ? {
            OR: [
              { id: { contains: normalizedQuery } },
              { phone: { contains: normalizedQuery } },
              { firstName: { contains: normalizedQuery } },
              { lastName: { contains: normalizedQuery } },
            ],
          }
        : {}),
    },
  };

  const [enrollments, count] = await Promise.all([
    prisma.activatedCourses.findMany({
      where,
      orderBy: { activatedAt: "desc" },
      select: {
        id: true,
        isActive: true,
        activatedAt: true,
        user: { select: { id: true, firstName: true, lastName: true, phone: true } },
      },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.activatedCourses.count({ where }),
  ]);
  const totalPages = Math.max(1, Math.ceil(count / pageSize));
  const formatDate = (date: Date) => new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(date);
  const queryString = new URLSearchParams({
    ...(q ? { q } : {}),
    ...(status !== "all" ? { status } : {}),
  });

  return (
    <div className="space-y-6">
      <PageHeader title={t("courseStudentsTitle")} actions={
        permissions.can("ENROLLMENTS_EDIT") ? (
          <AdminModal title={t("grantEnrollment")} trigger={<Button color="brand"><Plus className="size-4" />{t("grantEnrollment")}</Button>}>
            <form action={grantCourseEnrollment} className="grid gap-4">
              <input type="hidden" name="courseId" value={course.id} />
              <PhoneField id="course-enrollment-phone" label={t("studentNumber")} countryLabel={t("countryCode")} />
              <Button type="submit" color="brand">{t("grantEnrollment")}</Button>
            </form>
          </AdminModal>
        ) : null
      } />

      <AdminListFilters
        query={q}
        placeholder={t("searchCourseStudents")}
        filters={[{
          name: "status",
          label: t("statusColumn"),
          value: status,
          options: [
            { value: "all", label: t("all") },
            { value: "active", label: t("active") },
            { value: "inactive", label: t("inactive") },
          ],
        }]}
      />

      <section className="admin-data-table">
        <div className="admin-data-table-header hidden grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,.8fr)_minmax(0,.8fr)_4rem] gap-4 px-5 py-3 md:grid">
          <span>{t("nameColumn")}</span><span>{t("phoneColumn")}</span><span>{t("registeredColumn")}</span><span>{t("statusColumn")}</span><span>{t("actionsColumn")}</span>
        </div>
        <div className="admin-data-table-body divide-y divide-border">
          {enrollments.map((enrollment) => (
            <article key={enrollment.id} className="admin-data-table-row grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,.8fr)_minmax(0,.8fr)_4rem] gap-4 px-5 py-4 md:items-center">
              <p data-label={t("nameColumn")} className="min-w-0 font-bold">{[enrollment.user.firstName, enrollment.user.lastName].filter(Boolean).join(" ") || "—"}</p>
              <p data-label={t("phoneColumn")} dir="ltr" className="text-sm text-muted-foreground">{enrollment.user.phone}</p>
              <p data-label={t("registeredColumn")} className="text-xs text-muted-foreground">{formatDate(enrollment.activatedAt)}</p>
              <div data-label={t("statusColumn")}><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${enrollment.isActive ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"}`}>{enrollment.isActive ? t("active") : t("inactive")}</span></div>
              <div data-label={t("actionsColumn")} className="admin-table-cell-actions">
                <PermissionGuard permission="ENROLLMENTS_EDIT">
                  <AdminActionsMenu label={t("actionsColumn")}>
                    <form action={setCourseEnrollmentActive}>
                      <input type="hidden" name="enrollmentId" value={enrollment.id} />
                      <input type="hidden" name="courseId" value={course.id} />
                      <input type="hidden" name="isActive" value={String(!enrollment.isActive)} />
                      <Button type="submit" size="sm" variant="ghost" color={enrollment.isActive ? "destructive" : "brand"}>{enrollment.isActive ? t("revokeEnrollment") : t("restoreEnrollment")}</Button>
                    </form>
                  </AdminActionsMenu>
                </PermissionGuard>
              </div>
            </article>
          ))}
          {enrollments.length === 0 && <p className="p-10 text-center text-sm text-muted-foreground">{t("noEnrollments")}</p>}
        </div>
      </section>

      {totalPages > 1 && (
        <nav className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3" aria-label={t("pagination")}>
          <Button asChild variant="outline" size="sm"><Link aria-disabled={page <= 1} href={`?${queryString.toString()}${queryString.size ? "&" : ""}page=${Math.max(1, page - 1)}`}>{t("previous")}</Link></Button>
          <span className="text-sm text-muted-foreground">{page} / {totalPages}</span>
          <Button asChild variant="outline" size="sm"><Link aria-disabled={page >= totalPages} href={`?${queryString.toString()}${queryString.size ? "&" : ""}page=${Math.min(totalPages, page + 1)}`}>{t("next")}</Link></Button>
        </nav>
      )}
    </div>
  );
}
