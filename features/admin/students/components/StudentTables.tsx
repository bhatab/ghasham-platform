import Link from "next/link";
import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";

import { banPendingStudent, removePendingStudent } from "@/actions/admin/access/write";
import {
  banRegisteredStudent,
  deleteStudent,
  toggleStudentActive,
  unbanRegisteredStudent,
} from "@/actions/admin/users/write";
import { AdminActionsMenu } from "@/components/admin/AdminActionsMenu";
import { AdminModal } from "@/components/admin/AdminModal";
import { HoldToConfirmButton } from "@/components/admin/HoldToConfirmButton";
import { PermissionGuard } from "@/components/admin/PermissionGuard";
import { PendingStudentFormClient } from "@/components/admin/students/PendingStudentFormClient";
import { Button } from "@/components/ui/Button";
import { getPhoneFieldDefaults } from "@/lib/phone";
import type { AdminContentOption, PendingStudentForm, StudentListItem, StudentListStatus } from "@/features/admin/students/types";

type Translator = Awaited<ReturnType<typeof getTranslations>>;

export function StudentsTable({
  students,
  t,
  contents,
  contentNames,
  formatDateTime,
}: {
  students: StudentListItem[];
  t: Translator;
  contents: AdminContentOption[];
  contentNames: Map<string, string>;
  formatDateTime: (date: Date) => string;
}) {
  return (
    <section className="admin-data-table">
      <div className="admin-data-table-header hidden grid-cols-[minmax(0,.9fr)_minmax(0,.9fr)_minmax(0,1.05fr)_minmax(0,.65fr)_minmax(0,.9fr)_minmax(0,.85fr)_4rem] gap-4 px-5 py-3 md:grid">
        <span>{t("firstNameColumn")}</span>
        <span>{t("lastNameColumn")}</span>
        <span>{t("phoneColumn")}</span>
        <span>{t("genderColumn")}</span>
        <span>{t("lastLoginColumn")}</span>
        <span>{t("statusColumn")}</span>
        <span>{t("actionsColumn")}</span>
      </div>
      <div className="admin-data-table-body divide-y divide-border">
        {students.map((student) => (
          <article key={`${student.kind}:${student.id}`} className="admin-data-table-row grid grid-cols-[minmax(0,.9fr)_minmax(0,.9fr)_minmax(0,1.05fr)_minmax(0,.65fr)_minmax(0,.9fr)_minmax(0,.85fr)_4rem] gap-4 px-5 py-4 md:items-center">
            <p data-label={t("firstNameColumn")} className="font-bold">{student.firstName || "—"}</p>
            <p data-label={t("lastNameColumn")} className="font-bold">{student.lastName || "—"}</p>
            <p data-label={t("phoneColumn")} dir="ltr" className="text-sm text-muted-foreground">{student.phone}</p>
            <p data-label={t("genderColumn")} className="text-sm font-bold">{genderLabel(student.gender, t)}</p>
            <p data-label={t("lastLoginColumn")} className="text-xs text-muted-foreground">{student.lastLogin ? formatDateTime(student.lastLogin) : "—"}</p>
            <div data-label={t("statusColumn")}>
              <StatusBadge status={student.status} t={t} />
            </div>
            <div data-label={t("actionsColumn")} className="admin-table-cell-actions">
              {student.kind === "registered" ? (
                <RegisteredStudentActions student={student} t={t} />
              ) : (
                <PendingStudentActions student={student} t={t} contents={contents} contentNames={contentNames} />
              )}
            </div>
          </article>
        ))}
        {students.length === 0 && <p className="p-10 text-center text-sm text-muted-foreground">{t("noStudents")}</p>}
      </div>
    </section>
  );
}

function RegisteredStudentActions({ student, t }: { student: StudentListItem; t: Translator }) {
  return (
    <AdminActionsMenu label={t("actionsColumn")}>
      <Button asChild size="sm" variant="ghost" className="w-full justify-start">
        <Link href={`/admin/students/${student.id}`}>{t("details")}</Link>
      </Button>

      <PermissionGuard permission="USERS_EDIT">
        {!student.ban && student.status !== "scheduled_delete" && (
          <AdminModal
            title={student.isActive ? t("disableAccount") : t("enableAccount")}
            size="sm"
            trigger={<Button size="sm" variant="ghost" color={student.isActive ? "destructive" : "brand"} className="w-full justify-start">{student.isActive ? t("disableAccount") : t("enableAccount")}</Button>}
          >
            <form action={toggleStudentActive} className="grid gap-4">
              <input type="hidden" name="userId" value={student.id} />
              <input type="hidden" name="isActive" value={String(!student.isActive)} />
              <p className="text-sm leading-6 text-muted-foreground">{student.isActive ? t("disableAccountWarning") : t("enableAccountWarning")}</p>
              <Button type="submit" color={student.isActive ? "destructive" : "brand"} size="default" className="w-full">{student.isActive ? t("disableAccount") : t("enableAccount")}</Button>
            </form>
          </AdminModal>
        )}
      </PermissionGuard>

      <PermissionGuard permission="BANS_EDIT">
        {student.ban ? (
          <form action={unbanRegisteredStudent}>
            <input type="hidden" name="userId" value={student.id} />
            <Button type="submit" size="sm" variant="ghost" color="brand" className="w-full justify-start">{t("unbanPhoneNumber")}</Button>
          </form>
        ) : (
          <AdminModal
            title={t("banPhoneNumber")}
            size="md"
            trigger={<Button size="sm" variant="ghost" color="destructive" className="w-full justify-start">{t("banPhoneNumber")}</Button>}
          >
            <form action={banRegisteredStudent} className="grid gap-4">
              <input type="hidden" name="userId" value={student.id} />
              <label className="grid gap-2 text-sm font-bold">{t("banReason")}<input type="text" name="reason" maxLength={300} /></label>
              <Button type="submit" color="destructive" size="default" className="w-full">{t("confirmBanPhone")}</Button>
            </form>
          </AdminModal>
        )}
      </PermissionGuard>

      <PermissionGuard permission="USERS_DELETE">
        <AdminModal title={t("deleteStudent")} size="md" trigger={<Button size="sm" variant="ghost" color="destructive" className="w-full justify-start">{t("delete")}</Button>}>
          <form action={deleteStudent} className="grid gap-4">
            <input type="hidden" name="userId" value={student.id} />
            <input type="hidden" name="confirmation" value="DELETE" />
            <p className="text-sm leading-6 text-muted-foreground">{t("deleteStudentPermanentWarning")}</p>
            <HoldToConfirmButton label={t("holdToDelete")} holdingLabel={t("keepHolding")} showIcon={false} className="min-h-0 h-9 w-full rounded-lg border-transparent px-3 text-sm font-medium shadow-none" />
          </form>
        </AdminModal>
      </PermissionGuard>
    </AdminActionsMenu>
  );
}

function PendingStudentActions({
  student,
  t,
  contents,
  contentNames,
}: {
  student: StudentListItem;
  t: Translator;
  contents: AdminContentOption[];
  contentNames: Map<string, string>;
}) {
  const selectedCodes = (student.courseShortCode ?? "").split(",").map((code) => code.trim()).filter(Boolean);
  const phoneDefaults = getPhoneFieldDefaults(student.phone);

  return (
    <AdminActionsMenu label={t("actionsColumn")}>
      <Button asChild size="sm" variant="ghost" className="w-full justify-start">
        <Link href={`/admin/students/pending/${student.id}`}>{t("details")}</Link>
      </Button>
      <PermissionGuard anyOf={["USERS_EDIT", "ALLOWLIST_EDIT"]}>
        <PendingStudentModal
          title={t("editPendingStudent")}
          trigger={<Button size="sm" variant="ghost" className="w-full justify-start">{t("editLabel")}</Button>}
          t={t}
          contents={contents}
          contentNames={contentNames}
          student={{
            phone: student.phone,
            firstName: student.firstName,
            lastName: student.lastName,
            selectedCodes,
            ...phoneDefaults,
          }}
        />
      </PermissionGuard>
      <PermissionGuard permission="BANS_EDIT">
        <AdminModal title={t("banPhoneNumber")} size="md" trigger={<Button size="sm" variant="ghost" color="destructive" className="w-full justify-start">{t("banPhoneNumber")}</Button>}>
          <form action={banPendingStudent} className="grid gap-4">
            <input type="hidden" name="id" value={student.id} />
            <label className="grid gap-2 text-sm font-bold">{t("banReason")}<input type="text" name="reason" maxLength={300} /></label>
            <Button type="submit" color="destructive" size="default" className="w-full">{t("confirmBanPhone")}</Button>
          </form>
        </AdminModal>
      </PermissionGuard>
      <PermissionGuard anyOf={["USERS_DELETE", "ALLOWLIST_EDIT"]}>
        <AdminModal title={t("deletePendingStudent")} size="md" trigger={<Button size="sm" variant="ghost" color="destructive" className="w-full justify-start">{t("delete")}</Button>}>
          <form action={removePendingStudent} className="grid gap-4">
            <input type="hidden" name="id" value={student.id} />
            <p className="text-sm leading-6 text-muted-foreground">{t("deletePendingStudentWarning")}</p>
            <HoldToConfirmButton label={t("holdToDelete")} holdingLabel={t("keepHolding")} showIcon={false} className="min-h-0 h-9 w-full rounded-lg border-transparent px-3 text-sm font-medium shadow-none" />
          </form>
        </AdminModal>
      </PermissionGuard>
    </AdminActionsMenu>
  );
}

function StatusBadge({ status, t }: { status: StudentListStatus; t: Translator }) {
  const styles: Record<StudentListStatus, string> = {
    active: "bg-success/10 text-success",
    inactive: "bg-muted text-muted-foreground",
    pending: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
    scheduled_delete: "bg-destructive/10 text-destructive",
  };
  const labels: Record<StudentListStatus, string> = {
    active: t("statusActiveMasculine"),
    inactive: t("statusInactiveMasculine"),
    pending: t("statusPendingActivation"),
    scheduled_delete: t("statusScheduledDelete"),
  };
  return <span className={`w-fit rounded-full px-2.5 py-1 text-xs font-bold ${styles[status]}`}>{labels[status]}</span>;
}

function genderLabel(gender: string | null, t: Translator) {
  if (gender === "male") return t("genderMale");
  if (gender === "female") return t("genderFemale");
  return "—";
}

export function PendingStudentModal({ title, trigger, t, contents, contentNames, student }: { title: string; trigger: ReactNode; t: Translator; contents: AdminContentOption[]; contentNames: Map<string, string>; student?: PendingStudentForm }) {
  return (
    <AdminModal title={title} size="lg" trigger={trigger}>
      <PendingStudentFormClient
        contents={contents.map((content) => ({ ...content, label: contentNames.get(content.shortCode) ?? t("unknownCourse") }))}
        student={student}
        copy={{ firstName: t("firstName"), lastName: t("lastName"), phone: t("phoneColumn"), country: t("countryCode"), allowedContent: t("allowedContent"), save: t("saveChanges"), unknownCourse: t("unknownCourse"), success: t("saveChanges"), errors: { INVALID: t("pendingStudentInvalid"), PHONE_IN_USE: t("pendingStudentPhoneInUse"), BANNED: t("pendingStudentBanned"), OUT_OF_SCOPE: t("pendingStudentOutOfScope"), NOT_FOUND: t("pendingStudentNotFound"), FAILED: t("pendingStudentFailed") } }}
      />
    </AdminModal>
  );
}
