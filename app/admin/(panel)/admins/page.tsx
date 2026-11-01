import { getAdminMetadata } from "@/lib/seo";
import { Plus } from "lucide-react";
import { getTranslations } from "next-intl/server";

import type { Prisma } from "@/app/generated/prisma/client";
import { deleteAdminAccount, updateAdminPermissions } from "@/actions/admin/admins/write";
import { AdminAccessEditor } from "@/components/admin/AdminAccessEditor";
import { CreateAdminAccountForm } from "@/components/admin/CreateAdminAccountForm";
import { AdminActionsMenu } from "@/components/admin/AdminActionsMenu";
import { AdminListFilters } from "@/components/admin/AdminListFilters";
import { AdminPagination } from "@/components/admin/AdminPagination";
import { AdminModal } from "@/components/admin/AdminModal";
import { HoldToConfirmButton } from "@/components/admin/HoldToConfirmButton";
import { PageHeader } from "@/components/admin/PageHeader";
import { PhoneField } from "@/components/admin/PhoneField";
import { Button } from "@/components/ui/Button";
import { requireAdminUser } from "@/lib/admin";
import { getCourseDisplayName } from "@/lib/course-code";
import { PermissionSet, PERMISSION_GROUPS, getGroupPermissions, type PermissionKey } from "@/lib/permissions";
import prisma from "@/lib/prisma";
import { getSiteUrl } from "@/lib/seo";


export async function generateMetadata() {
  return getAdminMetadata("adminsTitle");
}

export default async function AdminAdminsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; access?: string; status?: string; page?: string }>;
}) {
  const { user: currentUser, permissions } = await requireAdminUser({ permission: "ADMINS_VIEW" });
  const [{ q = "", access = "all", status = "all", page: pageParam = "1" }, t, courseT] = await Promise.all([
    searchParams,
    getTranslations("Admin"),
    getTranslations("MyContent"),
  ]);

  const page = Math.max(1, Number.parseInt(pageParam, 10) || 1);
  const pageSize = 20;
  const normalizedQuery = q.trim().slice(0, 80);
  const where: Prisma.UserWhereInput = {
    AND: [
      { OR: [{ isAdmin: true }, { permissions: { not: "0" } }] },
      ...(normalizedQuery
        ? [{ OR: [{ phone: { contains: normalizedQuery } }, { firstName: { contains: normalizedQuery } }, { lastName: { contains: normalizedQuery } }] }]
        : []),
      ...(access === "full" ? [{ isAdmin: true }] : access === "limited" ? [{ isAdmin: false, permissions: { not: "0" } }] : []),
      ...(status === "active" ? [{ isActive: true }] : status === "inactive" ? [{ isActive: false }] : []),
    ],
  };

  const courseWhere: Prisma.AvailableCoursesWhereInput | undefined = currentUser.isAdmin
    ? undefined
    : { activatedCourses: { some: { userId: currentUser.id, isActive: true } } };

  const [admins, adminCount, courses] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: [{ isAdmin: "desc" }, { createdAt: "asc" }],
      select: {
        id: true,
        firstName: true,
        lastName: true,
        phone: true,
        isActive: true,
        isAdmin: true,
        permissions: true,
        activatedCourses: {
          where: { isActive: true },
          select: { courseId: true },
        },
      },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.user.count({ where }),
    prisma.availableCourses.findMany({
      where: courseWhere,
      orderBy: [{ isActive: "desc" }, { shortCode: "asc" }],
      select: { id: true, shortCode: true, isActive: true },
      take: 100,
    }),
  ]);

  const totalPages = Math.max(1, Math.ceil(adminCount / pageSize));
  const courseNames = new Map<string, string>(courses.map((course) => [course.id, getCourseDisplayName(course.shortCode, (key) => courseT(key))]));
  const grantableGroups = PERMISSION_GROUPS.map((group) => ({
    ...group,
    permissions: getGroupPermissions(group.key).filter(
      (permission) => currentUser.isAdmin || permissions.can(permission.key as PermissionKey),
    ),
  })).filter((group) => group.permissions.length > 0);

  const canCreate = currentUser.isAdmin || permissions.can("ADMINS_CREATE");
  const canEdit = currentUser.isAdmin || permissions.can("ADMINS_EDIT");
  const canDelete = currentUser.isAdmin || permissions.can("ADMINS_DELETE");
  const queryString = new URLSearchParams({
    ...(q ? { q } : {}),
    ...(access !== "all" ? { access } : {}),
    ...(status !== "all" ? { status } : {}),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("adminsTitle")}
        actions={canCreate ? (
          <AdminModal title={t("grantAdminTitle")} size="xl" autoCloseOnSubmit={false} trigger={<Button color="brand"><Plus className="size-4" />{t("grantAdmin")}</Button>}>
            <CreateAdminAccountForm
              platformUrl={getSiteUrl().toString()}
              copy={{
                submit: t("addAdmin"), credentialsTitle: t("adminCredentialsTitle"), credentialsHelp: t("adminCredentialsHelp"), phone: t("phoneColumn"), password: t("passwordLabel"), platformLink: t("platformLink"), copyAll: t("copyLoginDetails"), copied: t("copied"),
                errors: { INVALID: t("adminCreateInvalid"), PHONE_IN_USE: t("adminPhoneInUse"), PERMISSIONS_REQUIRED: t("adminPermissionsRequired"), COURSES_REQUIRED: t("adminCoursesRequired"), FORBIDDEN: t("forbidden"), FAILED: t("adminCreateFailed") },
              }}
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="grid gap-2 text-sm font-bold text-foreground"><span>{t("firstName")}</span><input name="firstName" required minLength={2} maxLength={80} autoComplete="off" /></label>
                <label className="grid gap-2 text-sm font-bold text-foreground"><span>{t("lastName")}</span><input name="lastName" maxLength={80} autoComplete="off" /></label>
              </div>
              <PhoneField id="new-admin-phone" label={t("phoneColumn")} countryLabel={t("countryCode")} />
              <AdminAccessEditor
                title={t("accessType")}
                fullLabel={t("fullPermissions")}
                limitedLabel={t("limitedPermissions")}
                fullHelp={t("fullAccessHelp")}
                limitedHelp={t("limitedAccessHelp")}
                allowFull={currentUser.isAdmin}
              >
                <section className="grid gap-4">
                  <PermissionEditor groups={grantableGroups} t={t} />
                  <CourseEditor courses={courses} courseNames={courseNames} t={t} />
                </section>
              </AdminAccessEditor>
            </CreateAdminAccountForm>
          </AdminModal>
        ) : null}
      />

      <AdminListFilters
        query={q}
        placeholder={t("searchAdmins")}
        filters={[
          {
            name: "access",
            label: t("accessType"),
            value: access,
            options: [
              { value: "all", label: t("all") },
              { value: "full", label: t("fullPermissions") },
              { value: "limited", label: t("limitedPermissions") },
            ],
          },
          {
            name: "status",
            label: t("statusColumn"),
            value: status,
            options: [
              { value: "all", label: t("all") },
              { value: "active", label: t("statusActiveMasculine") },
              { value: "inactive", label: t("statusInactiveMasculine") },
            ],
          },
        ]}
      />

      <section className="admin-data-table">
        <div className="admin-data-table-header hidden grid-cols-[minmax(0,1.35fr)_minmax(0,.8fr)_minmax(0,1.2fr)_minmax(0,.55fr)_4rem] gap-4 px-5 py-3 md:grid">
          <span>{t("adminColumn")}</span><span>{t("roleColumn")}</span><span>{t("enabledCourses")}</span><span>{t("statusColumn")}</span><span>{t("actionsColumn")}</span>
        </div>
        <div className="admin-data-table-body divide-y divide-border">
          {admins.map((admin) => {
            const isSelf = admin.id === currentUser.id;
            const adminPermissions = PermissionSet.fromHex(admin.permissions);
            const selectedCourseIds = admin.activatedCourses.map((item) => item.courseId);
            const selectedCourseNames = selectedCourseIds.map((id) => courseNames.get(id)).filter(Boolean) as string[];
            const mayEditLimited = !admin.isAdmin && !isSelf && canEdit;
            const mayDeleteLimited = !admin.isAdmin && !isSelf && canDelete;
            const mayDeleteRoot = admin.isAdmin && !isSelf && currentUser.isAdmin && canDelete;

            return (
              <article key={admin.id} className="admin-data-table-row grid grid-cols-[minmax(0,1.35fr)_minmax(0,.8fr)_minmax(0,1.2fr)_minmax(0,.55fr)_4rem] gap-4 px-5 py-4 md:items-center">
                <div data-label={t("adminColumn")} className="min-w-0">
                  <p className="truncate font-black text-foreground">{[admin.firstName, admin.lastName].filter(Boolean).join(" ") || t("unnamedAdmin")}{isSelf ? ` (${t("you")})` : ""}</p>
                  <p dir="ltr" className="mt-1 text-xs text-muted-foreground">{admin.phone}</p>
                </div>
                <div data-label={t("roleColumn")}><span className="rounded-full bg-muted px-2.5 py-1 text-xs font-bold text-muted-foreground">{admin.isAdmin ? t("fullPermissions") : t("permissionsCount", { count: adminPermissions.toPermissionsArray().length })}</span></div>
                <div data-label={t("enabledCourses")} className="flex flex-wrap gap-1.5">
                  {admin.isAdmin ? <span className="text-sm font-bold text-brand">{t("allCourses")}</span> : selectedCourseNames.length ? selectedCourseNames.map((name) => <span key={name} className="rounded-lg bg-brand/10 px-2 py-1 text-xs font-bold text-brand">{name}</span>) : <span className="text-sm text-muted-foreground">—</span>}
                </div>
                <div data-label={t("statusColumn")}><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${admin.isActive ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive"}`}>{admin.isActive ? t("statusActiveMasculine") : t("statusInactiveMasculine")}</span></div>
                <div data-label={t("actionsColumn")} className="admin-table-cell-actions">
                  {(mayEditLimited || mayDeleteLimited || mayDeleteRoot) ? (
                    <AdminActionsMenu label={t("actionsColumn")}>
                      {mayEditLimited && (
                        <AdminModal title={t("editAdminPermissions")} size="xl" trigger={<Button variant="ghost" size="sm">{t("editLabel")}</Button>}>
                          <form action={updateAdminPermissions} className="grid gap-5">
                            <input type="hidden" name="userId" value={admin.id} />
                            <PermissionEditor groups={grantableGroups} t={t} selected={adminPermissions} />
                            <CourseEditor courses={courses} courseNames={courseNames} t={t} selectedCourseIds={selectedCourseIds} />
                            <Button type="submit" color="brand">{t("savePermissions")}</Button>
                          </form>
                        </AdminModal>
                      )}
                      {(mayDeleteLimited || mayDeleteRoot) && <AdminModal title={t("deleteAdminAccount")} size="md" trigger={<Button variant="ghost" color="destructive" size="sm">{t("deleteAdminAccount")}</Button>}><form action={deleteAdminAccount} className="grid gap-4"><input type="hidden" name="userId" value={admin.id} /><p className="text-sm leading-6 text-muted-foreground">{t("deleteAdminAccountWarning")}</p><HoldToConfirmButton label={t("holdToDelete")} holdingLabel={t("keepHolding")} showIcon={false} /></form></AdminModal>}
                    </AdminActionsMenu>
                  ) : <span>—</span>}
                </div>
              </article>
            );
          })}
          {admins.length === 0 && <p className="p-10 text-center text-sm text-muted-foreground">{t("noAdmins")}</p>}
        </div>
        <AdminPagination page={page} totalPages={totalPages} previousLabel={t("previous")} nextLabel={t("next")} ariaLabel={t("pagination")} baseQuery={queryString} />
      </section>
    </div>
  );
}

type PermissionGroup = { key: string; permissions: ReturnType<typeof getGroupPermissions> };
type AdminTranslator = Awaited<ReturnType<typeof getTranslations>>;
type CourseOption = { id: string; shortCode: string; isActive: boolean };

function PermissionEditor({ groups, t, selected }: { groups: PermissionGroup[]; t: AdminTranslator; selected?: PermissionSet }) {
  return (
    <section>
      <h3 className="mb-3 font-black">{t("adminPermissions")}</h3>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {groups.map((group) => (
          <fieldset key={group.key} className="rounded-2xl border border-border bg-muted/30 p-4">
            <legend className="px-1 text-xs font-black text-muted-foreground">{t(`group_${group.key}`)}</legend>
            <div className="mt-2 grid gap-2">
              {group.permissions.map((permission) => (
                <label key={permission.key} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-semibold hover:bg-background">
                  <input type="checkbox" name="permissions" value={permission.key} defaultChecked={selected?.can(permission.key as PermissionKey)} className="size-4 accent-brand" />
                  <span>{t(`permission_${permission.key}`)}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </div>
    </section>
  );
}

function CourseEditor({ courses, courseNames, t, selectedCourseIds = [] }: { courses: CourseOption[]; courseNames: Map<string, string>; t: AdminTranslator; selectedCourseIds?: string[] }) {
  return (
    <fieldset>
      <legend className="mb-3 font-black">{t("enabledCourses")}</legend>
      <div className="grid max-h-64 gap-2 overflow-y-auto rounded-2xl border border-border bg-muted/25 p-3 sm:grid-cols-2">
        {courses.map((course) => (
          <label key={course.id} className="flex cursor-pointer items-center gap-2 rounded-xl bg-background p-3 text-sm font-bold">
            <input type="checkbox" name="courseIds" value={course.id} defaultChecked={selectedCourseIds.includes(course.id)} className="size-4 accent-brand" />
            <span>{courseNames.get(course.id)}</span>
          </label>
        ))}
        {courses.length === 0 && <p className="p-3 text-sm text-muted-foreground">{t("noCourses")}</p>}
      </div>
    </fieldset>
  );
}
