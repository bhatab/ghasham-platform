import { getDateLocale } from "@/i18n/format";
import { getAdminMetadata } from "@/lib/seo";
import { FileSearch, Plus } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";

import { Prisma } from "@/app/generated/prisma/client";
import { getAccessCourseOptions } from "@/actions/admin/access/read";
import { AdminListFilters } from "@/components/admin/AdminListFilters";
import { AdminPagination } from "@/components/admin/AdminPagination";
import { AdminModal } from "@/components/admin/AdminModal";
import { PageHeader } from "@/components/admin/PageHeader";
import { PermissionGuard } from "@/components/admin/PermissionGuard";
import { StudentBookTraceTool } from "@/components/admin/StudentBookTraceTool";
import { Button } from "@/components/ui/button";
import { requireAdminUser } from "@/lib/admin";
import { getCourseDisplayName } from "@/lib/course-code";
import prisma from "@/lib/prisma";
import { PendingStudentModal, StudentsTable } from "@/features/admin/students/components/StudentTables";
import type { StudentListItem, StudentListStatus } from "@/features/admin/students/types";

export async function generateMetadata() {
  return getAdminMetadata("studentsTitle");
}

type RawStudentRow = {
  kind: "registered" | "pending";
  id: string;
  firstName: string | null;
  lastName: string | null;
  phone: string;
  gender: string | null;
  lastLogin: Date | null;
  status: StudentListStatus;
  isActive: boolean | number;
  courseShortCode: string | null;
  sortDate: Date;
};

type RawCountRow = { total: bigint | number };

export default async function AdminStudentsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; page?: string }>;
}) {
  const { user } = await requireAdminUser({
    anyOf: ["USERS_VIEW", "USERS_CREATE", "USERS_EDIT", "USERS_DELETE", "ALLOWLIST_VIEW", "ALLOWLIST_EDIT"],
  });

  const [{ q = "", status: requestedStatus = "all", page: pageParam = "1" }, t, courseT, locale, contents] = await Promise.all([
    searchParams,
    getTranslations("Admin"),
    getTranslations("MyContent"),
    getLocale(),
    getAccessCourseOptions(),
  ]);

  const allowedStatuses = new Set(["all", "active", "inactive", "pending", "scheduled_delete"]);
  const status = allowedStatuses.has(requestedStatus) ? requestedStatus : "all";
  const page = Math.max(1, Number.parseInt(pageParam, 10) || 1);
  const pageSize = 20;
  const offset = (page - 1) * pageSize;
  const normalizedQuery = q.trim().slice(0, 80);
  const searchLike = `%${normalizedQuery}%`;
  const contentNames = new Map<string, string>(
    contents.map((content) => [content.shortCode, getCourseDisplayName(content.shortCode, (key) => courseT(key))]),
  );
  const scopedCourseIds = contents.map((content) => content.id);

  const searchRegistered = normalizedQuery
    ? Prisma.sql`AND (u.id LIKE ${searchLike} OR u.phone LIKE ${searchLike} OR u.firstName LIKE ${searchLike} OR u.lastName LIKE ${searchLike})`
    : Prisma.empty;
  const searchPending = normalizedQuery
    ? Prisma.sql`AND (ka.phone LIKE ${searchLike} OR ka.firstName LIKE ${searchLike} OR ka.lastName LIKE ${searchLike})`
    : Prisma.empty;

  const registeredScope = user.isAdmin
    ? Prisma.empty
    : scopedCourseIds.length
      ? Prisma.sql`AND EXISTS (
          SELECT 1 FROM activated_courses ac
          WHERE ac.userId = u.id AND ac.isActive = 1 AND ac.courseId IN (${Prisma.join(scopedCourseIds)})
        )`
      : Prisma.sql`AND 1 = 0`;
  const pendingScope = user.isAdmin
    ? Prisma.empty
    : scopedCourseIds.length
      ? Prisma.sql`AND EXISTS (
          SELECT 1 FROM known_allowed_courses kac
          WHERE kac.knownAllowedId = ka.id AND kac.courseId IN (${Prisma.join(scopedCourseIds)})
        )`
      : Prisma.sql`AND 1 = 0`;

  const registeredStatus = status === "active"
    ? Prisma.sql`AND u.isActive = 1 AND u.deletionScheduledFor IS NULL`
    : status === "inactive"
      ? Prisma.sql`AND u.isActive = 0 AND u.deletionScheduledFor IS NULL`
      : status === "scheduled_delete"
        ? Prisma.sql`AND u.deletionScheduledFor IS NOT NULL`
        : Prisma.empty;

  const branches: Prisma.Sql[] = [];
  if (status !== "pending") {
    branches.push(Prisma.sql`
      SELECT
        'registered' AS kind,
        u.id AS id,
        u.firstName AS firstName,
        u.lastName AS lastName,
        u.phone AS phone,
        u.gender AS gender,
        (SELECT MAX(rt.createdAt) FROM refresh_tokens rt WHERE rt.userId = u.id) AS lastLogin,
        CASE
          WHEN u.deletionScheduledFor IS NOT NULL THEN 'scheduled_delete'
          WHEN u.isActive = 1 THEN 'active'
          ELSE 'inactive'
        END AS status,
        u.isActive AS isActive,
        NULL AS courseShortCode,
        u.createdAt AS sortDate
      FROM \`user\` u
      WHERE u.isAdmin = 0 AND u.permissions = '0'
      ${registeredStatus}
      ${searchRegistered}
      ${registeredScope}
    `);
  }
  if (status === "all" || status === "pending") {
    branches.push(Prisma.sql`
      SELECT
        'pending' AS kind,
        ka.id AS id,
        ka.firstName AS firstName,
        ka.lastName AS lastName,
        ka.phone AS phone,
        NULL AS gender,
        NULL AS lastLogin,
        'pending' AS status,
        0 AS isActive,
        (SELECT GROUP_CONCAT(kac.courseShortCode ORDER BY kac.courseShortCode SEPARATOR ',')
          FROM known_allowed_courses kac WHERE kac.knownAllowedId = ka.id) AS courseShortCode,
        ka.updatedAt AS sortDate
      FROM known_allowed ka
      LEFT JOIN \`user\` existing_user ON existing_user.phone = ka.phone
      WHERE existing_user.id IS NULL
      ${searchPending}
      ${pendingScope}
    `);
  }

  const unionSql = Prisma.join(branches, " UNION ALL ");
  const [rawRows, countRows] = await Promise.all([
    prisma.$queryRaw<RawStudentRow[]>(Prisma.sql`
      SELECT * FROM (${unionSql}) student_rows
      ORDER BY sortDate DESC
      LIMIT ${pageSize} OFFSET ${offset}
    `),
    prisma.$queryRaw<RawCountRow[]>(Prisma.sql`
      SELECT COUNT(*) AS total FROM (${unionSql}) student_rows
    `),
  ]);

  const registeredPhones = rawRows.filter((row) => row.kind === "registered").map((row) => row.phone);
  const bans = registeredPhones.length
    ? await prisma.bannedUsers.findMany({
        where: { phone: { in: registeredPhones } },
        select: { phone: true, reason: true, createdAt: true },
      })
    : [];
  const bansByPhone = new Map(bans.map((ban) => [ban.phone, ban]));
  const rows: StudentListItem[] = rawRows.map((row) => ({
    kind: row.kind,
    id: row.id,
    firstName: row.firstName,
    lastName: row.lastName,
    phone: row.phone,
    gender: row.gender,
    lastLogin: row.lastLogin ? new Date(row.lastLogin) : null,
    status: row.status,
    isActive: Boolean(row.isActive),
    courseShortCode: row.courseShortCode,
    ban: row.kind === "registered" ? bansByPhone.get(row.phone) ?? null : null,
  }));

  const rowCount = Number(countRows[0]?.total ?? 0);
  const totalPages = Math.max(1, Math.ceil(rowCount / pageSize));
  const queryString = new URLSearchParams({
    ...(q ? { q } : {}),
    ...(status !== "all" ? { status } : {}),
  });
  const formatDateTime = (date: Date) =>
    new Intl.DateTimeFormat(getDateLocale(locale), { dateStyle: "medium", timeStyle: "short" }).format(date);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("studentsTitle")}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <PermissionGuard allOf={["USERS_VIEW", "BOOKS_VIEW"]}>
              <AdminModal
                title={t("traceBookCopy")}
                size="lg"
                autoCloseOnSubmit={false}
                trigger={<Button variant="outline"><FileSearch className="size-4" />{t("traceBookCopy")}</Button>}
              >
                <StudentBookTraceTool locale={locale} labels={{
                  chooseFile: t("choosePdfCopy"), pdfLimit: t("pdfUploadLimit", { max: 20 }), analyze: t("analyzePdfCopy"), analyzing: t("analyzingPdfCopy"), openStudent: t("studentDetailsButton"), documentType: t("traceDocumentType"), bookDocument: t("traceBookDocument"), paperTestDocument: t("tracePaperTestDocument"), fileName: t("fileNameColumn"), studentName: t("studentNameColumn"), studentNumber: t("studentNumber"), downloadDate: t("downloadDate"), downloadStatusLabel: t("downloadStatusLabel"), uploadDropHint: t("uploadDropHint"), INVALID_FILE: t("traceInvalidFile"), NO_TRACKING_DATA: t("traceNoTrackingData"), RECORD_NOT_FOUND: t("traceRecordNotFound"), NO_PERMISSION: t("noPermission"), unknownError: t("traceUnknownError"), success: t("downloadSucceeded"), failed: t("downloadFailed"), blocked: t("downloadFailed"), preparing: t("downloadPending"), active: t("downloadSucceeded"), completed: t("downloadSucceeded")
                }} />
              </AdminModal>
            </PermissionGuard>
            <PermissionGuard anyOf={["USERS_CREATE", "ALLOWLIST_EDIT"]}>
              <PendingStudentModal
                title={t("addStudentNew")}
                trigger={<Button color="brand"><Plus className="size-4" />{t("addStudentNew")}</Button>}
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
        filters={[{
          name: "status",
          label: t("statusColumn"),
          value: status,
          options: [
            { value: "all", label: t("all") },
            { value: "active", label: t("statusActiveMasculine") },
            { value: "inactive", label: t("statusInactiveMasculine") },
            { value: "pending", label: t("statusPendingActivation") },
            { value: "scheduled_delete", label: t("statusScheduledDelete") },
          ],
        }]}
      />

      <StudentsTable
        students={rows}
        t={t}
        contents={contents}
        contentNames={contentNames}
        formatDateTime={formatDateTime}
      />
      <AdminPagination page={page} totalPages={totalPages} previousLabel={t("previous")} nextLabel={t("next")} ariaLabel={t("pagination")} baseQuery={queryString} />
    </div>
  );
}
