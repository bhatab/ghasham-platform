import { getDateLocale } from "@/i18n/format";
import { getAdminMetadata } from "@/lib/seo";
import type { ReactNode } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";

import type { Prisma } from "@/app/generated/prisma/client";
import { createCourse, deleteCourse } from "@/actions/admin/courses/write";
import { AdminActionsMenu } from "@/components/admin/AdminActionsMenu";
import { AdminListFilters } from "@/components/admin/AdminListFilters";
import { EducationalContentForm } from "@/components/admin/EducationalContentForm";
import { AdminPagination } from "@/components/admin/AdminPagination";
import { AdminModal } from "@/components/admin/AdminModal";
import { PageHeader } from "@/components/admin/PageHeader";
import { HoldToConfirmButton } from "@/components/admin/HoldToConfirmButton";
import { PermissionGuard } from "@/components/admin/PermissionGuard";
import { Button } from "@/components/ui/Button";
import { requireAdminUser } from "@/lib/admin";
import { getCourseDisplayName } from "@/lib/course-code";
import prisma from "@/lib/prisma";


export async function generateMetadata() {
  return getAdminMetadata("contentTitle");
}

export default async function AdminContentPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; page?: string }>;
}) {
  const { user, permissions } = await requireAdminUser({ permission: "COURSES_VIEW" });
  const [{ q = "", status = "all", page: pageParam = "1" }, t, courseT, locale] = await Promise.all([
    searchParams,
    getTranslations("Admin"),
    getTranslations("MyContent"),
    getLocale(),
  ]);
  const page = Math.max(1, Number.parseInt(pageParam, 10) || 1);
  const pageSize = 20;

  const normalizedQuery = q.trim().toLocaleLowerCase(locale).slice(0, 80);
  const year = normalizedQuery.match(/\d{4}/)?.[0];
  const examType = /تحصيلي|tahsili/.test(normalizedQuery)
    ? "a"
    : /قدرات|saat/.test(normalizedQuery)
      ? "e"
      : null;
  const scheduleType = /مبكر|early/.test(normalizedQuery)
    ? "e"
    : /عادي|منتظم|regular/.test(normalizedQuery)
      ? "n"
      : null;
  const codeFilters: Prisma.AvailableCoursesWhereInput[] = [];
  if (examType && scheduleType) codeFilters.push({ shortCode: { startsWith: `${examType}${scheduleType}` } });
  else if (examType) codeFilters.push({ shortCode: { startsWith: examType } });
  else if (scheduleType) codeFilters.push({ OR: [{ shortCode: { startsWith: `a${scheduleType}` } }, { shortCode: { startsWith: `e${scheduleType}` } }] });
  if (year) codeFilters.push({ shortCode: { contains: year } });
  if (normalizedQuery && codeFilters.length === 0) codeFilters.push({ shortCode: { contains: normalizedQuery } });

  const courseScope: Prisma.AvailableCoursesWhereInput = user.isAdmin
    ? {}
    : { activatedCourses: { some: { userId: user.id, isActive: true } } };
  const where: Prisma.AvailableCoursesWhereInput = {
    ...courseScope,
    ...(status === "active" ? { isActive: true } : status === "inactive" ? { isActive: false } : {}),
    ...(codeFilters.length ? { AND: codeFilters } : {}),
  };

  const [courses, courseCount, sourceCourses] = await Promise.all([
    prisma.availableCourses.findMany({
      where,
      orderBy: [{ isActive: "desc" }, { shortCode: "asc" }],
      select: {
        id: true,
        shortCode: true,
        startingDate: true,
        endingDate: true,
        isActive: true,
      },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.availableCourses.count({ where }),
    prisma.availableCourses.findMany({
      where: courseScope,
      orderBy: [{ isActive: "desc" }, { shortCode: "asc" }],
      select: { id: true, shortCode: true, startingDate: true, endingDate: true, isActive: true },
      take: 100,
    }),
  ]);

  const visibleCourses = courses.map((course) => ({
    ...course,
    displayName: getCourseDisplayName(course.shortCode, (key) => courseT(key)),
  }));
  const namedSources = sourceCourses.map((course) => ({
    ...course,
    displayName: getCourseDisplayName(course.shortCode, (key) => courseT(key)),
  }));
  const totalPages = Math.max(1, Math.ceil(courseCount / pageSize));
  const formatDate = (date: Date) => new Intl.DateTimeFormat(getDateLocale(locale), { dateStyle: "medium" }).format(date);
  const queryString = new URLSearchParams({ ...(q ? { q } : {}), ...(status !== "all" ? { status } : {}) });

  return (
    <div className="space-y-6">
      <PageHeader title={t("contentTitle")} actions={
        <PermissionGuard permission="COURSES_CREATE">
          <ContentModal title={t("createEducationalContent")} action={createCourse} trigger={<Button color="brand"><Plus className="size-4" />{t("addEducationalContent")}</Button>} t={t} sources={namedSources} canMigrateBooks={permissions.canAny(["BOOKS_CREATE", "FILES_UPLOAD"])} canMigrateStudents={permissions.can("ENROLLMENTS_EDIT")} locale={locale} />
        </PermissionGuard>
      } />

      <AdminListFilters
        query={q}
        placeholder={t("searchCourses")}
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
        <div className="admin-data-table-header hidden grid-cols-[minmax(0,1.7fr)_minmax(0,.9fr)_minmax(0,.9fr)_minmax(0,.7fr)_4rem] gap-4 px-5 py-3 md:grid">
          <span>{t("educationalContentName")}</span><span>{t("startDate")}</span><span>{t("endDate")}</span><span>{t("statusColumn")}</span><span>{t("actionsColumn")}</span>
        </div>
        <div className="admin-data-table-body divide-y divide-border">
          {visibleCourses.map((content) => (
            <article key={content.id} className="admin-data-table-row grid grid-cols-[minmax(0,1.7fr)_minmax(0,.9fr)_minmax(0,.9fr)_minmax(0,.7fr)_4rem] gap-4 px-5 py-4 md:items-center">
              <Link data-label={t("educationalContentName")} href={`/admin/courses/${content.id}/settings`} className="font-black text-foreground hover:text-brand">{content.displayName}</Link>
              <p data-label={t("startDate")} className="text-sm text-muted-foreground">{formatDate(content.startingDate)}</p>
              <p data-label={t("endDate")} className="text-sm text-muted-foreground">{formatDate(content.endingDate)}</p>
              <div data-label={t("statusColumn")}><span className={`w-fit rounded-full px-2.5 py-1 text-xs font-bold ${content.isActive ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"}`}>{content.isActive ? t("active") : t("inactive")}</span></div>
              <div data-label={t("actionsColumn")} className="admin-table-cell-actions">
                <AdminActionsMenu label={t("actionsColumn")}>
                  <Button asChild size="sm" variant="ghost"><Link href={`/admin/courses/${content.id}/settings`}>{t("manage")}</Link></Button>
                  <PermissionGuard permission="COURSES_DELETE">
                    <AdminModal title={t("deleteEducationalContent")} size="sm" trigger={<Button size="sm" variant="ghost" color="destructive">{t("delete")}</Button>}>
                      <form action={deleteCourse} className="grid gap-4">
                        <input type="hidden" name="courseId" value={content.id} />
                        <input type="hidden" name="confirmation" value="DELETE" />
                        <p className="text-sm leading-6 text-muted-foreground">{t("deleteCourseWarning")}</p>
                        <HoldToConfirmButton label={t("holdToDelete")} holdingLabel={t("keepHolding")} className="w-full" showIcon={false} />
                      </form>
                    </AdminModal>
                  </PermissionGuard>
                </AdminActionsMenu>
              </div>
            </article>
          ))}
          {visibleCourses.length === 0 && <p className="p-10 text-center text-sm text-muted-foreground">{t("noEducationalContent")}</p>}
        </div>
      </section>

      <AdminPagination page={page} totalPages={totalPages} previousLabel={t("previous")} nextLabel={t("next")} ariaLabel={t("pagination")} baseQuery={queryString} />
    </div>
  );
}

type Translator = Awaited<ReturnType<typeof getTranslations>>;
type ContentData = { id: string; shortCode: string; startingDate: Date; endingDate: Date; isActive: boolean };
type SourceData = ContentData & { displayName: string };

function ContentModal({ title, action, trigger, t, content, sources, canMigrateBooks, canMigrateStudents, locale }: { title: string; action: (data: FormData) => Promise<void>; trigger: ReactNode; t: Translator; content?: ContentData; sources: SourceData[]; canMigrateBooks: boolean; canMigrateStudents: boolean; locale: string }) {
  return (
    <AdminModal title={title} size={content ? "lg" : "xl"} trigger={trigger}>
      <EducationalContentForm
        action={action}
        content={content ? { ...content, startingDate: content.startingDate.toISOString().slice(0, 10), endingDate: content.endingDate.toISOString().slice(0, 10) } : undefined}
        sources={sources.map((source) => ({ ...source, startingDate: source.startingDate.toISOString().slice(0, 10), endingDate: source.endingDate.toISOString().slice(0, 10) }))}
        canMigrateBooks={canMigrateBooks}
        canMigrateStudents={canMigrateStudents}
        locale={locale}
        copy={{
          contentType: t("contentType"), tahsili: t("tahsili"), saat: "SAAT", contentSchedule: t("contentSchedule"), regular: t("regular"), early: t("early"), year: t("year"),
          startDate: t("startDate"), endDate: t("endDate"), activeLabel: t("activeLabel"), copyFromExisting: t("copyFromExisting"),
          sourceContent: t("sourceEducationalContent"), structure: t("curriculaLessonsToCopy"), books: t("booksToCopy"), questions: t("questionsToCopy"), explanations: t("explanationsToCopy"), students: t("studentsToCopy"), enabled: t("enabled"), disabled: t("disabled"),
          saveChanges: t("saveChanges"), createEducationalContent: t("createEducationalContent"),
        }}
      />
    </AdminModal>
  );
}
