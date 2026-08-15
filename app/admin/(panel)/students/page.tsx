import { getAdminMetadata } from "@/lib/seo";
import type { ReactNode } from "react";
import Link from "next/link";
import { Ban, Download, Eye, FileSearch, Plus, ShieldCheck, Smartphone } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";

import type { Prisma } from "@/app/generated/prisma/client";
import { banPendingStudent, removePendingStudent, upsertPendingStudent } from "@/actions/admin/access/write";
import { getAccessCourseOptions } from "@/actions/admin/access/read";
import {
  banRegisteredStudent,
  deleteStudent,
  toggleStudentActive,
  unbanRegisteredStudent,
  updateStudentDetails,
} from "@/actions/admin/users/write";
import { AdminActionsMenu } from "@/components/admin/AdminActionsMenu";
import { AdminListFilters } from "@/components/admin/AdminListFilters";
import { AdminModal } from "@/components/admin/AdminModal";
import { PageHeader } from "@/components/admin/PageHeader";
import { PermissionGuard } from "@/components/admin/PermissionGuard";
import { PhoneField } from "@/components/admin/PhoneField";
import { StudentBookTraceTool } from "@/components/admin/StudentBookTraceTool";
import { Button } from "@/components/ui/Button";
import { requireAdminUser } from "@/lib/admin";
import { getCourseDisplayName } from "@/lib/course-code";
import { getPhoneFieldDefaults } from "@/lib/phone";
import prisma from "@/lib/prisma";

export async function generateMetadata() {
  return getAdminMetadata("studentsTitle");
}

export default async function AdminStudentsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; scope?: string; status?: string; page?: string }>;
}) {
  const { user, permissions } = await requireAdminUser({
    anyOf: ["USERS_VIEW", "USERS_CREATE", "USERS_EDIT", "USERS_DELETE", "ALLOWLIST_VIEW", "ALLOWLIST_EDIT"],
  });

  const [
    { q = "", scope: requestedScope = "registered", status = "all", page: pageParam = "1" },
    t,
    courseT,
    locale,
    contents,
  ] = await Promise.all([
    searchParams,
    getTranslations("Admin"),
    getTranslations("MyContent"),
    getLocale(),
    getAccessCourseOptions(),
  ]);

  const canViewRegistered = permissions.can("USERS_VIEW");
  const canViewPending = permissions.canAny(["ALLOWLIST_VIEW", "ALLOWLIST_EDIT", "USERS_VIEW"]);
  const scope = requestedScope === "pending" && canViewPending
    ? "pending"
    : canViewRegistered
      ? "registered"
      : "pending";
  const page = Math.max(1, Number.parseInt(pageParam, 10) || 1);
  const pageSize = 20;
  const normalizedQuery = q.trim().slice(0, 80);
  const contentNames = new Map<string, string>(
    contents.map((content) => [
      content.shortCode,
      getCourseDisplayName(content.shortCode, (key) => courseT(key)),
    ]),
  );

  const scopedCourseIds = contents.map((content) => content.id);
  const scopedCourseCodes = contents.map((content) => content.shortCode);
  const registeredWhere: Prisma.UserWhereInput = {
    isAdmin: false,
    permissions: "0",
    ...(!user.isAdmin
      ? { activatedCourses: { some: { courseId: { in: scopedCourseIds }, isActive: true } } }
      : {}),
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
    ...(status === "active" ? { isActive: true } : status === "inactive" ? { isActive: false } : {}),
  };
  const pendingWhere: Prisma.KnownAllowedWhereInput = {
    AND: [
      ...(normalizedQuery
        ? [{ OR: [{ phone: { contains: normalizedQuery } }, { firstName: { contains: normalizedQuery } }, { lastName: { contains: normalizedQuery } }] }]
        : []),
      ...(!user.isAdmin
        ? [{ OR: scopedCourseCodes.map((code) => ({ courseShortCode: { contains: code } })) }]
        : []),
    ],
  };

  let registeredRows: RegisteredStudent[] = [];
  let pendingRows: PendingStudent[] = [];
  let rowCount = 0;

  if (scope === "registered") {
    const [students, count] = await Promise.all([
      prisma.user.findMany({
        where: registeredWhere,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          phone: true,
          isActive: true,
          createdAt: true,
          updatedAt: true,
          activatedCourses: {
            where: {
              isActive: true,
              ...(!user.isAdmin ? { courseId: { in: scopedCourseIds } } : {}),
            },
            orderBy: { activatedAt: "desc" },
            select: {
              activatedAt: true,
              course: { select: { id: true, shortCode: true } },
            },
          },
          refreshTokens: {
            where: { isRevoked: false, expiresAt: { gt: new Date() } },
            orderBy: { createdAt: "desc" },
            take: 5,
            select: { id: true, deviceName: true, deviceType: true, createdAt: true, expiresAt: true },
          },
          bookDownloads: {
            where: !user.isAdmin ? { book: { courseId: { in: scopedCourseIds } } } : {},
            orderBy: { createdAt: "desc" },
            take: 20,
            select: {
              id: true,
              fileName: true,
              ipAddress: true,
              userAgent: true,
              status: true,
              failureCode: true,
              createdAt: true,
              completedAt: true,
              book: { select: { id: true, title: true, course: { select: { shortCode: true } } } },
            },
          },
          _count: {
            select: {
              activatedCourses: {
                where: {
                  isActive: true,
                  ...(!user.isAdmin ? { courseId: { in: scopedCourseIds } } : {}),
                },
              },
              bookDownloads: {
                where: {
                  status: "success",
                  ...(!user.isAdmin ? { book: { courseId: { in: scopedCourseIds } } } : {}),
                },
              },
            },
          },
        },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.user.count({ where: registeredWhere }),
    ]);

    const bans = students.length
      ? await prisma.bannedUsers.findMany({
          where: { phone: { in: students.map((student) => student.phone) } },
          select: { phone: true, reason: true, createdAt: true },
        })
      : [];
    const bansByPhone = new Map(bans.map((ban) => [ban.phone, ban]));
    registeredRows = students.map((student) => ({
      ...student,
      ban: bansByPhone.get(student.phone) ?? null,
    })) as RegisteredStudent[];
    rowCount = count;
  } else {
    [pendingRows, rowCount] = await Promise.all([
      prisma.knownAllowed.findMany({
        where: pendingWhere,
        orderBy: { updatedAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.knownAllowed.count({ where: pendingWhere }),
    ]);
  }

  const totalPages = Math.max(1, Math.ceil(rowCount / pageSize));
  const queryString = new URLSearchParams({
    ...(q ? { q } : {}),
    ...(scope !== "registered" ? { scope } : {}),
    ...(status !== "all" && scope === "registered" ? { status } : {}),
  });
  const formatDateTime = (date: Date) =>
    new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(date);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("studentsTitle")}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <PermissionGuard allOf={["USERS_VIEW", "BOOKS_VIEW"]}>
              <AdminModal title={t("traceBookCopy")} size="xl" trigger={<Button variant="outline"><FileSearch className="size-4" />{t("traceBookCopy")}</Button>}>
                <StudentBookTraceTool labels={{
                  description: t("traceBookDescription"), chooseFile: t("choosePdfCopy"), analyze: t("analyzePdfCopy"), analyzing: t("analyzingPdfCopy"), matchFound: t("traceMatchFound"), openStudent: t("openStudent"), phone: t("phoneColumn"), studentId: t("studentId"), book: t("fileTitle"), curriculum: t("curriculumName"), course: t("educationalContent"), downloadId: t("downloadId"), ip: t("ipAddress"), status: t("statusColumn"), downloadTime: t("downloadTime"), failureCode: t("downloadFailureCode"), userAgent: t("userAgent"), INVALID_FILE: t("traceInvalidFile"), NO_TRACKING_DATA: t("traceNoTrackingData"), RECORD_NOT_FOUND: t("traceRecordNotFound"), NO_PERMISSION: t("noPermission"), unknownError: t("traceUnknownError")
                }} />
              </AdminModal>
            </PermissionGuard>
            <PermissionGuard anyOf={["USERS_CREATE", "ALLOWLIST_EDIT"]}>
              <PendingStudentModal
                title={t("addPendingStudent")}
                trigger={<Button color="brand"><Plus className="size-4" />{t("addStudent")}</Button>}
                t={t}
                contents={contents}
                contentNames={contentNames}
              />
            </PermissionGuard>
          </div>
        }
      />

      <AdminListFilters
        query={q}
        placeholder={t("searchStudents")}
        filters={[
          {
            name: "scope",
            label: t("studentAccountType"),
            value: scope,
            options: [
              ...(canViewRegistered ? [{ value: "registered", label: t("registeredStudents") }] : []),
              ...(canViewPending ? [{ value: "pending", label: t("notActivatedStudents") }] : []),
            ],
          },
          ...(scope === "registered"
            ? [{
                name: "status",
                label: t("statusColumn"),
                value: status,
                options: [
                  { value: "all", label: t("all") },
                  { value: "active", label: t("active") },
                  { value: "inactive", label: t("inactive") },
                ],
              }]
            : []),
        ]}
      />

      {scope === "registered" ? (
        <RegisteredStudentsTable
          students={registeredRows}
          count={rowCount}
          t={t}
          contentNames={contentNames}
          formatDateTime={formatDateTime}
        />
      ) : (
        <PendingStudentsTable
          students={pendingRows}
          count={rowCount}
          t={t}
          contents={contents}
          contentNames={contentNames}
        />
      )}

      {totalPages > 1 && (
        <nav className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3" aria-label={t("pagination")}>
          <Button asChild variant="outline" size="sm">
            <Link aria-disabled={page <= 1} href={`?${queryString.toString()}${queryString.size ? "&" : ""}page=${Math.max(1, page - 1)}`}>{t("previous")}</Link>
          </Button>
          <span className="text-sm text-muted-foreground">{page} / {totalPages}</span>
          <Button asChild variant="outline" size="sm">
            <Link aria-disabled={page >= totalPages} href={`?${queryString.toString()}${queryString.size ? "&" : ""}page=${Math.min(totalPages, page + 1)}`}>{t("next")}</Link>
          </Button>
        </nav>
      )}
    </div>
  );
}

type Translator = Awaited<ReturnType<typeof getTranslations>>;
type ContentOption = { id: string; shortCode: string };
type RegisteredStudent = {
  id: string;
  firstName: string | null;
  lastName: string | null;
  phone: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  ban: { phone: string; reason: string | null; createdAt: Date } | null;
  activatedCourses: Array<{ activatedAt: Date; course: { id: string; shortCode: string } }>;
  refreshTokens: Array<{ id: string; deviceName: string | null; deviceType: string | null; createdAt: Date; expiresAt: Date }>;
  bookDownloads: Array<{
    id: string;
    fileName: string;
    ipAddress: string | null;
    userAgent: string | null;
    status: "preparing" | "success" | "failed" | "blocked";
    failureCode: string | null;
    createdAt: Date;
    completedAt: Date | null;
    book: { id: string; title: string; course: { shortCode: string } };
  }>;
  _count: { activatedCourses: number; bookDownloads: number };
};
type PendingStudent = { id: string; phone: string; firstName: string | null; lastName: string | null; courseShortCode: string };
type PendingStudentForm = { phone: string; firstName: string | null; lastName: string | null; selectedCodes: string[]; country: "SA" | "AE" | "KW"; localNumber: string };

function RegisteredStudentsTable({
  students,
  count,
  t,
  contentNames,
  formatDateTime,
}: {
  students: RegisteredStudent[];
  count: number;
  t: Translator;
  contentNames: Map<string, string>;
  formatDateTime: (date: Date) => string;
}) {
  return (
    <section className="admin-data-table">
      <div className="flex items-center justify-between border-b border-border bg-muted/40 px-5 py-4">
        <h2 className="font-black">{t("registeredStudents")}</h2>
        <span className="rounded-full bg-background px-2.5 py-1 text-xs font-bold text-muted-foreground">{count}</span>
      </div>
      <div className="admin-data-table-header hidden grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,.6fr)_minmax(0,.6fr)_minmax(0,.7fr)_4rem] gap-4 px-5 py-3 md:grid">
        <span>{t("nameColumn")}</span><span>{t("phoneColumn")}</span><span>{t("allowedContent")}</span><span>{t("downloadsColumn")}</span><span>{t("statusColumn")}</span><span>{t("actionsColumn")}</span>
      </div>
      <div className="admin-data-table-body divide-y divide-border">
        {students.map((student) => {
          const name = [student.firstName, student.lastName].filter(Boolean).join(" ") || "—";
          return (
            <article key={student.id} className="admin-data-table-row grid grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,.6fr)_minmax(0,.6fr)_minmax(0,.7fr)_4rem] gap-4 px-5 py-4 md:items-center">
              <p data-label={t("nameColumn")} className="font-bold">{name}</p>
              <p data-label={t("phoneColumn")} dir="ltr" className="text-sm text-muted-foreground">{student.phone}</p>
              <p data-label={t("allowedContent")} className="text-sm font-bold">{student._count.activatedCourses}</p>
              <p data-label={t("downloadsColumn")} className="text-sm font-bold">{student._count.bookDownloads}</p>
              <div data-label={t("statusColumn")}>
                <span className={`w-fit rounded-full px-2.5 py-1 text-xs font-bold ${student.ban ? "bg-destructive/10 text-destructive" : student.isActive ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"}`}>
                  {student.ban ? t("banned") : student.isActive ? t("active") : t("inactive")}
                </span>
              </div>
              <div data-label={t("actionsColumn")} className="admin-table-cell-actions">
                <AdminActionsMenu label={t("actionsColumn")}>
                  <AdminModal title={t("studentDetails")} size="xl" trigger={<Button size="sm" variant="ghost"><Eye className="size-4" />{t("details")}</Button>}>
                    <StudentDetails student={student} t={t} contentNames={contentNames} formatDateTime={formatDateTime} />
                  </AdminModal>

                  <PermissionGuard permission="USERS_EDIT">
                    <AdminModal title={t("editStudent")} trigger={<Button size="sm" variant="ghost">{t("editLabel")}</Button>}>
                      <form action={updateStudentDetails} className="grid gap-4">
                        <input type="hidden" name="userId" value={student.id} />
                        <label className="grid gap-2 text-sm font-bold">{t("firstName")}<input name="firstName" defaultValue={student.firstName ?? ""} maxLength={80} /></label>
                        <label className="grid gap-2 text-sm font-bold">{t("lastName")}<input name="lastName" defaultValue={student.lastName ?? ""} maxLength={80} /></label>
                        <Button type="submit" color="brand">{t("saveChanges")}</Button>
                      </form>
                    </AdminModal>
                    {!student.ban && (
                      <form action={toggleStudentActive}>
                        <input type="hidden" name="userId" value={student.id} />
                        <input type="hidden" name="isActive" value={String(!student.isActive)} />
                        <Button type="submit" size="sm" variant="ghost" color={student.isActive ? "destructive" : "brand"}>{student.isActive ? t("deactivate") : t("activate")}</Button>
                      </form>
                    )}
                  </PermissionGuard>

                  <PermissionGuard permission="BANS_EDIT">
                    {student.ban ? (
                      <form action={unbanRegisteredStudent}>
                        <input type="hidden" name="userId" value={student.id} />
                        <Button type="submit" size="sm" variant="ghost" color="brand">{t("unbanStudent")}</Button>
                      </form>
                    ) : (
                      <AdminModal title={t("banStudent")} size="md" trigger={<Button size="sm" variant="ghost" color="destructive"><Ban className="size-4" />{t("banStudent")}</Button>}>
                        <form action={banRegisteredStudent} className="grid gap-4">
                          <input type="hidden" name="userId" value={student.id} />
                          <label className="grid gap-2 text-sm font-bold">{t("banReason")}<textarea name="reason" rows={4} maxLength={300} /></label>
                          <Button type="submit" color="destructive">{t("confirmBan")}</Button>
                        </form>
                      </AdminModal>
                    )}
                  </PermissionGuard>

                  <PermissionGuard permission="USERS_DELETE">
                    <AdminModal title={t("deleteStudent")} size="md" trigger={<Button size="sm" variant="ghost" color="destructive">{t("delete")}</Button>}>
                      <form action={deleteStudent} className="grid gap-3">
                        <input type="hidden" name="userId" value={student.id} />
                        <input name="confirmation" required pattern="DELETE" placeholder={t("typeDeleteToConfirm")} />
                        <Button type="submit" color="destructive">{t("confirmDelete")}</Button>
                      </form>
                    </AdminModal>
                  </PermissionGuard>
                </AdminActionsMenu>
              </div>
            </article>
          );
        })}
        {students.length === 0 && <p className="p-10 text-center text-sm text-muted-foreground">{t("noStudents")}</p>}
      </div>
    </section>
  );
}

function StudentDetails({
  student,
  t,
  contentNames,
  formatDateTime,
}: {
  student: RegisteredStudent;
  t: Translator;
  contentNames: Map<string, string>;
  formatDateTime: (date: Date) => string;
}) {
  return (
    <div className="space-y-6">
      <dl className="grid gap-3 rounded-2xl border border-border bg-muted/20 p-4 sm:grid-cols-2">
        <Detail label={t("studentId")} value={student.id} mono />
        <Detail label={t("phoneColumn")} value={student.phone} mono />
        <Detail label={t("registeredAt")} value={formatDateTime(student.createdAt)} />
        <Detail label={t("updatedAt")} value={formatDateTime(student.updatedAt)} />
        <Detail label={t("activeDevices")} value={String(student.refreshTokens.length)} />
        <Detail label={t("downloadsColumn")} value={String(student._count.bookDownloads)} />
      </dl>

      {student.ban && (
        <div className="rounded-2xl border border-destructive/20 bg-destructive/5 p-4 text-sm">
          <div className="flex items-center gap-2 font-black text-destructive"><ShieldCheck className="size-4" />{t("banned")}</div>
          <p className="mt-2 leading-6 text-muted-foreground">{student.ban.reason || t("noBanReason")}</p>
          <p className="mt-1 text-xs text-muted-foreground">{formatDateTime(student.ban.createdAt)}</p>
        </div>
      )}

      <section>
        <h3 className="text-sm font-black">{t("allowedContent")}</h3>
        <div className="mt-3 flex flex-wrap gap-2">
          {student.activatedCourses.map((item) => (
            <span key={item.course.id} className="rounded-xl border border-brand/15 bg-brand/5 px-3 py-2 text-xs font-bold text-brand">
              {contentNames.get(item.course.shortCode) ?? item.course.shortCode}
            </span>
          ))}
          {student.activatedCourses.length === 0 && <p className="text-sm text-muted-foreground">{t("noActiveContent")}</p>}
        </div>
      </section>

      <section>
        <div className="flex items-center justify-between gap-3">
          <h3 className="flex items-center gap-2 text-sm font-black"><Smartphone className="size-4" />{t("activeDevices")}</h3>
          <span className="text-xs text-muted-foreground">{student.refreshTokens.length} / 3</span>
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {student.refreshTokens.map((device) => (
            <div key={device.id} className="rounded-xl border border-border p-3 text-xs">
              <p className="font-bold text-foreground">{device.deviceName || t("unknownDevice")}</p>
              <p className="mt-1 text-muted-foreground">{device.deviceType || "—"}</p>
              <p className="mt-1 text-muted-foreground">{formatDateTime(device.createdAt)}</p>
            </div>
          ))}
          {student.refreshTokens.length === 0 && <p className="text-sm text-muted-foreground">{t("noActiveDevices")}</p>}
        </div>
      </section>

      <section>
        <div className="flex items-center justify-between gap-3">
          <h3 className="flex items-center gap-2 text-sm font-black"><Download className="size-4" />{t("recentDownloads")}</h3>
          <span className="text-xs text-muted-foreground">{t("showingLatestDownloads", { count: student.bookDownloads.length })}</span>
        </div>
        <div className="mt-3 overflow-hidden rounded-2xl border border-border">
          {student.bookDownloads.map((download) => (
            <div key={download.id} className="border-b border-border p-4 text-xs last:border-b-0">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-black text-foreground">{download.book.title}</p>
                  <p className="mt-1 text-muted-foreground">{contentNames.get(download.book.course.shortCode) ?? download.book.course.shortCode}</p>
                </div>
                <span className={`rounded-full px-2 py-1 font-bold ${download.status === "success" ? "bg-success/10 text-success" : download.status === "blocked" ? "bg-destructive/10 text-destructive" : "bg-amber-500/10 text-amber-700 dark:text-amber-300"}`}>
                  {t(`downloadStatus.${download.status}`)}
                </span>
              </div>
              <div className="mt-3 grid gap-1.5 text-muted-foreground sm:grid-cols-2">
                <p>{t("downloadId")}: <code dir="ltr" className="font-bold text-foreground">{download.id}</code></p>
                <p>{t("downloadTime")}: {formatDateTime(download.createdAt)}</p>
                <p>{t("ipAddress")}: <span dir="ltr">{download.ipAddress || "—"}</span></p>
                <p>{t("downloadFailureCode")}: <span dir="ltr">{download.failureCode || "—"}</span></p>
              </div>
              {download.userAgent && <p dir="ltr" className="mt-2 break-all rounded-lg bg-muted/50 p-2 text-[11px] leading-5 text-muted-foreground">{download.userAgent}</p>}
            </div>
          ))}
          {student.bookDownloads.length === 0 && <p className="p-5 text-center text-sm text-muted-foreground">{t("noDownloads")}</p>}
        </div>
      </section>
    </div>
  );
}

function Detail({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <dt className="text-xs font-bold text-muted-foreground">{label}</dt>
      <dd dir={mono ? "ltr" : undefined} className={`mt-1 break-all text-sm font-bold text-foreground ${mono ? "font-mono" : ""}`}>{value}</dd>
    </div>
  );
}

function PendingStudentsTable({ students, count, t, contents, contentNames }: { students: PendingStudent[]; count: number; t: Translator; contents: ContentOption[]; contentNames: Map<string, string> }) {
  return (
    <section className="admin-data-table">
      <div className="flex items-center justify-between border-b border-border bg-muted/40 px-5 py-4"><h2 className="font-black">{t("notActivatedStudents")}</h2><span className="rounded-full bg-background px-2.5 py-1 text-xs font-bold text-muted-foreground">{count}</span></div>
      <div className="admin-data-table-header hidden grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,.7fr)_4rem] gap-4 px-5 py-3 md:grid"><span>{t("nameColumn")}</span><span>{t("phoneColumn")}</span><span>{t("allowedContent")}</span><span>{t("statusColumn")}</span><span>{t("actionsColumn")}</span></div>
      <div className="admin-data-table-body divide-y divide-border">
        {students.map((student) => {
          const selectedCodes = student.courseShortCode.split(",").map((code) => code.trim()).filter(Boolean);
          const phoneDefaults = getPhoneFieldDefaults(student.phone);
          return (
            <article key={student.id} className="admin-data-table-row grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,.7fr)_4rem] gap-4 px-5 py-4 md:items-center">
              <p data-label={t("nameColumn")} className="font-bold">{[student.firstName, student.lastName].filter(Boolean).join(" ") || "—"}</p>
              <p data-label={t("phoneColumn")} dir="ltr" className="text-sm text-muted-foreground">{student.phone}</p>
              <div data-label={t("allowedContent")} className="flex flex-wrap gap-1.5">{selectedCodes.map((code) => <span key={code} className="rounded-lg bg-brand/10 px-2 py-1 text-xs font-bold text-brand">{contentNames.get(code) ?? t("unknownCourse")}</span>)}</div>
              <div data-label={t("statusColumn")}><span className="w-fit rounded-full bg-amber-500/10 px-2.5 py-1 text-xs font-bold text-amber-700 dark:text-amber-300">{t("notActivated")}</span></div>
              <div data-label={t("actionsColumn")} className="admin-table-cell-actions">
                <AdminActionsMenu label={t("actionsColumn")}>
                  <PermissionGuard anyOf={["USERS_EDIT", "ALLOWLIST_EDIT"]}><PendingStudentModal title={t("editPendingStudent")} trigger={<Button size="sm" variant="ghost">{t("editLabel")}</Button>} t={t} contents={contents} contentNames={contentNames} student={{ ...student, selectedCodes, ...phoneDefaults }} /></PermissionGuard>
                  <PermissionGuard permission="BANS_EDIT"><AdminModal title={t("banStudent")} size="md" trigger={<Button size="sm" variant="ghost" color="destructive">{t("banPhone")}</Button>}><form action={banPendingStudent} className="grid gap-4"><input type="hidden" name="id" value={student.id} /><label className="grid gap-2 text-sm font-bold">{t("banReason")}<textarea name="reason" rows={3} maxLength={300} /></label><Button type="submit" color="destructive">{t("banStudent")}</Button></form></AdminModal></PermissionGuard>
                  <PermissionGuard anyOf={["USERS_DELETE", "ALLOWLIST_EDIT"]}><form action={removePendingStudent}><input type="hidden" name="id" value={student.id} /><Button type="submit" size="sm" variant="ghost" color="destructive">{t("delete")}</Button></form></PermissionGuard>
                </AdminActionsMenu>
              </div>
            </article>
          );
        })}
        {students.length === 0 && <p className="p-10 text-center text-sm text-muted-foreground">{t("noPendingSearchResults")}</p>}
      </div>
    </section>
  );
}

function PendingStudentModal({ title, trigger, t, contents, contentNames, student }: { title: string; trigger: ReactNode; t: Translator; contents: ContentOption[]; contentNames: Map<string, string>; student?: PendingStudentForm }) {
  return (
    <AdminModal title={title} size="lg" trigger={trigger}>
      <form action={upsertPendingStudent} className="grid gap-4 sm:grid-cols-2">
        {student && <input type="hidden" name="originalPhone" value={student.phone} />}
        <label className="grid gap-2 text-sm font-bold">{t("firstName")}<input name="firstName" required maxLength={80} defaultValue={student?.firstName ?? ""} /></label>
        <label className="grid gap-2 text-sm font-bold">{t("lastName")}<input name="lastName" maxLength={80} defaultValue={student?.lastName ?? ""} /></label>
        <PhoneField id={student ? `pending-phone-${student.phone}` : "pending-phone-new"} label={t("studentNumber")} countryLabel={t("countryCode")} className="sm:col-span-2" defaultCountry={student?.country} defaultValue={student?.localNumber} />
        <fieldset className="sm:col-span-2"><legend className="mb-2 text-sm font-bold">{t("allowedContent")}</legend><div className="grid gap-2 rounded-2xl border border-border bg-muted/30 p-3 sm:grid-cols-2">{contents.map((content) => <label key={content.id} className="flex cursor-pointer items-center gap-2 rounded-xl bg-background p-3 text-sm font-bold"><input type="checkbox" name="courseIds" value={content.id} defaultChecked={student?.selectedCodes.includes(content.shortCode)} className="size-4 accent-brand" /><span>{contentNames.get(content.shortCode) ?? t("unknownCourse")}</span></label>)}</div></fieldset>
        <Button type="submit" color="brand" className="sm:col-span-2">{t("saveChanges")}</Button>
      </form>
    </AdminModal>
  );
}
