import { getAdminMetadata } from "@/lib/seo";
import type { ReactNode } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";

import type { Prisma } from "@/app/generated/prisma/client";
import { createCourse, updateCourse } from "@/actions/admin/courses/write";
import { AdminActionsMenu } from "@/components/admin/AdminActionsMenu";
import { AdminListFilters } from "@/components/admin/AdminListFilters";
import { AdminModal } from "@/components/admin/AdminModal";
import { PageHeader } from "@/components/admin/PageHeader";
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
        _count: {
          select: {
            activatedCourses: { where: { user: { isAdmin: false, permissions: "0" }, isActive: true } },
            books: true,
          },
        },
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
  const formatDate = (date: Date) => new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(date);
  const contentNames = new Map<string, string>(namedSources.map((content) => [content.id, content.displayName]));
  const queryString = new URLSearchParams({ ...(q ? { q } : {}), ...(status !== "all" ? { status } : {}) });

  return (
    <div className="space-y-6">
      <PageHeader title={t("contentTitle")} actions={
        <PermissionGuard permission="COURSES_CREATE">
          <ContentModal title={t("createEducationalContent")} action={createCourse} trigger={<Button color="brand"><Plus className="size-4" />{t("addEducationalContent")}</Button>} t={t} sources={namedSources} contentNames={contentNames} canMigrateBooks={permissions.canAny(["BOOKS_CREATE", "FILES_UPLOAD"])} canMigrateStudents={permissions.can("ENROLLMENTS_EDIT")} />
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
        <div className="admin-data-table-header hidden grid-cols-[minmax(0,1.5fr)_minmax(0,.9fr)_minmax(0,.9fr)_minmax(0,.55fr)_minmax(0,.55fr)_minmax(0,.65fr)_4rem] gap-4 px-5 py-3 lg:grid">
          <span>{t("educationalContent")}</span><span>{t("startDate")}</span><span>{t("endDate")}</span><span>{t("studentsCount")}</span><span>{t("booksCount")}</span><span>{t("statusColumn")}</span><span>{t("actionsColumn")}</span>
        </div>
        <div className="admin-data-table-body divide-y divide-border">
          {visibleCourses.map((content) => (
            <article key={content.id} className="admin-data-table-row grid grid-cols-[minmax(0,1.5fr)_minmax(0,.9fr)_minmax(0,.9fr)_minmax(0,.55fr)_minmax(0,.55fr)_minmax(0,.65fr)_4rem] gap-4 px-5 py-4 lg:items-center">
              <Link data-label={t("educationalContent")} href={`/admin/courses/${content.id}/curricula`} className="font-black text-foreground hover:text-brand">{content.displayName}</Link>
              <p data-label={t("startDate")} className="text-sm text-muted-foreground">{formatDate(content.startingDate)}</p>
              <p data-label={t("endDate")} className="text-sm text-muted-foreground">{formatDate(content.endingDate)}</p>
              <p data-label={t("studentsCount")} className="text-sm font-black text-foreground">{content._count.activatedCourses}</p>
              <p data-label={t("booksCount")} className="text-sm font-black text-foreground">{content._count.books}</p>
              <div data-label={t("statusColumn")}><span className={`w-fit rounded-full px-2.5 py-1 text-xs font-bold ${content.isActive ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"}`}>{content.isActive ? t("active") : t("inactive")}</span></div>
              <div data-label={t("actionsColumn")} className="admin-table-cell-actions">
                <AdminActionsMenu label={t("actionsColumn")}>
                  <Button asChild size="sm" variant="ghost"><Link href={`/admin/courses/${content.id}/curricula`}>{t("manage")}</Link></Button>
                  <PermissionGuard permission="COURSES_EDIT"><ContentModal title={t("editEducationalContent")} action={updateCourse} trigger={<Button size="sm" variant="ghost">{t("editLabel")}</Button>} t={t} content={content} sources={[]} contentNames={contentNames} canMigrateBooks={false} canMigrateStudents={false} /></PermissionGuard>
                </AdminActionsMenu>
              </div>
            </article>
          ))}
          {visibleCourses.length === 0 && <p className="p-10 text-center text-sm text-muted-foreground">{t("noEducationalContent")}</p>}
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

type Translator = Awaited<ReturnType<typeof getTranslations>>;
type ContentData = { id: string; shortCode: string; startingDate: Date; endingDate: Date; isActive: boolean };

function ContentModal({ title, action, trigger, t, content, sources, contentNames, canMigrateBooks, canMigrateStudents }: { title: string; action: (data: FormData) => Promise<void>; trigger: ReactNode; t: Translator; content?: ContentData; sources: ContentData[]; contentNames: Map<string, string>; canMigrateBooks: boolean; canMigrateStudents: boolean }) {
  const examType = content?.shortCode.slice(0, 1).toLowerCase() ?? "a";
  const scheduleType = content?.shortCode.slice(1, 2).toLowerCase() ?? "n";
  const year = content?.shortCode.slice(2) ?? new Date().getFullYear().toString();
  return (
    <AdminModal title={title} size={content ? "lg" : "xl"} trigger={trigger}>
      <form action={action} className="grid gap-5">
        {content && <input type="hidden" name="courseId" value={content.id} />}
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="grid gap-2 text-sm font-bold">{t("contentType")}<select name="examType" defaultValue={examType}><option value="a">{t("tahsili")}</option><option value="e">SAAT</option></select></label>
          <label className="grid gap-2 text-sm font-bold">{t("contentSchedule")}<select name="scheduleType" defaultValue={scheduleType}><option value="n">{t("regular")}</option><option value="e">{t("early")}</option></select></label>
          <label className="grid gap-2 text-sm font-bold">{t("year")}<input name="year" type="number" inputMode="numeric" required min="2000" max="2999" defaultValue={year} /></label>
        </div>
        <div className="grid gap-4 sm:grid-cols-2"><label className="grid gap-2 text-sm font-bold">{t("startDate")}<input name="startingDate" type="date" defaultValue={content?.startingDate.toISOString().slice(0, 10)} /></label><label className="grid gap-2 text-sm font-bold">{t("endDate")}<input name="endingDate" type="date" defaultValue={content?.endingDate.toISOString().slice(0, 10)} /></label></div>
        <label className="flex items-center gap-2 rounded-xl border border-border p-3 text-sm font-bold"><input name="isActive" type="checkbox" value="true" defaultChecked={content?.isActive ?? true} className="size-4 accent-brand" />{t("activeLabel")}</label>

        {!content && sources.length > 0 && (canMigrateBooks || canMigrateStudents) && (
          <section className="grid gap-4 rounded-2xl border border-border bg-muted/25 p-4">
            <h3 className="font-black">{t("migrateExistingContent")}</h3>
            <fieldset><legend className="mb-2 text-sm font-bold">{t("migrationSources")}</legend><div className="grid max-h-52 gap-2 overflow-y-auto sm:grid-cols-2">{sources.map((source) => <label key={source.id} className="flex cursor-pointer items-center gap-2 rounded-xl border border-border bg-background p-3 text-sm font-bold"><input type="checkbox" name="migrateFromCourseIds" value={source.id} className="size-4 accent-brand" />{contentNames.get(source.id)}</label>)}</div></fieldset>
            <fieldset><legend className="mb-2 text-sm font-bold">{t("migrationItems")}</legend><div className="flex flex-wrap gap-2">{canMigrateBooks && <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-border bg-background px-3 py-2 text-sm font-bold"><input type="checkbox" name="migrationScopes" value="books" className="size-4 accent-brand" />{t("books")}</label>}{canMigrateStudents && <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-border bg-background px-3 py-2 text-sm font-bold"><input type="checkbox" name="migrationScopes" value="students" className="size-4 accent-brand" />{t("students")}</label>}</div></fieldset>
          </section>
        )}
        <Button type="submit" color="brand">{content ? t("saveChanges") : t("createEducationalContent")}</Button>
      </form>
    </AdminModal>
  );
}
