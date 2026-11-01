import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { getAccessCourseOptions } from "@/actions/admin/access/read";
import { banPendingStudent, removePendingStudent } from "@/actions/admin/access/write";
import { AdminModal } from "@/components/admin/AdminModal";
import { HoldToConfirmButton } from "@/components/admin/HoldToConfirmButton";
import { PageHeader } from "@/components/admin/PageHeader";
import { PermissionGuard } from "@/components/admin/PermissionGuard";
import { Button } from "@/components/ui/Button";
import { PendingStudentModal } from "@/features/admin/students/components/StudentTables";
import { getDateLocale } from "@/i18n/format";
import { getAdminMetadata } from "@/lib/seo";
import { requireAdminUser } from "@/lib/admin";
import { getCourseDisplayName } from "@/lib/course-code";
import { getPhoneFieldDefaults } from "@/lib/phone";
import prisma from "@/lib/prisma";

export async function generateMetadata() {
  return getAdminMetadata("pendingStudentDetails");
}

export default async function PendingStudentDetailsPage({ params }: { params: Promise<{ pendingId: string }> }) {
  const { pendingId } = await params;
  const { user: actor } = await requireAdminUser({ anyOf: ["ALLOWLIST_VIEW", "ALLOWLIST_EDIT", "USERS_VIEW"] });
  const [t, courseT, locale, contents] = await Promise.all([
    getTranslations("Admin"),
    getTranslations("MyContent"),
    getLocale(),
    getAccessCourseOptions(),
  ]);
  const record = await prisma.knownAllowed.findUnique({ where: { id: pendingId } });
  if (!record) notFound();
  const selectedCodes = record.courseShortCode.split(",").map((code) => code.trim()).filter(Boolean);
  if (!actor.isAdmin && !selectedCodes.some((code) => contents.some((content) => content.shortCode === code))) notFound();

  const existingUser = await prisma.user.findUnique({ where: { phone: record.phone }, select: { id: true } });
  if (existingUser) notFound();

  const contentNames = new Map(contents.map((content) => [content.shortCode, getCourseDisplayName(content.shortCode, (key) => courseT(key))]));
  const formatDateTime = (date: Date) => new Intl.DateTimeFormat(getDateLocale(locale), { dateStyle: "medium", timeStyle: "short" }).format(date);
  const phoneDefaults = getPhoneFieldDefaults(record.phone);
  const displayName = [record.firstName, record.lastName].filter(Boolean).join(" ") || record.phone;

  return (
    <div className="space-y-6">
      <PageHeader title={`${t("pendingStudentDetails")} — ${displayName}`} actions={<Button asChild variant="outline"><Link href="/admin/students?status=pending"><ArrowRight className="size-4" />{t("backToStudents")}</Link></Button>} />

      <section className="grid gap-4 rounded-2xl border border-border bg-card p-5 md:grid-cols-2">
        <Detail label={t("pendingRecordId")} value={record.id} mono />
        <Detail label={t("statusColumn")} value={t("statusPendingActivation")} />
        <Detail label={t("firstNameColumn")} value={record.firstName || "—"} />
        <Detail label={t("lastNameColumn")} value={record.lastName || "—"} />
        <Detail label={t("studentNumber")} value={record.phone} mono />
        <Detail label={t("pendingSince")} value={formatDateTime(record.createdAt)} />
        <Detail label={t("updatedAt")} value={formatDateTime(record.updatedAt)} />
      </section>

      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="mb-4 font-black">{t("allowedCourses")}</h2>
        <div className="flex flex-wrap gap-2">
          {selectedCodes.map((code) => <span key={code} className="rounded-xl border border-brand/15 bg-brand/5 px-3 py-2 text-sm font-bold text-brand">{contentNames.get(code) ?? code}</span>)}
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="font-black">{t("tabSecurity")}</h2>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">{t("pendingSecurityNote")}</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <PermissionGuard anyOf={["USERS_EDIT", "ALLOWLIST_EDIT"]}>
            <PendingStudentModal
              title={t("editPendingStudent")}
              trigger={<Button variant="outline" className="w-full">{t("editLabel")}</Button>}
              t={t}
              contents={contents}
              contentNames={contentNames}
              student={{ phone: record.phone, firstName: record.firstName, lastName: record.lastName, selectedCodes, ...phoneDefaults }}
            />
          </PermissionGuard>
          <PermissionGuard permission="BANS_EDIT">
            <AdminModal title={t("banPhoneNumber")} trigger={<Button variant="outline" color="destructive" className="w-full">{t("banPhoneNumber")}</Button>}>
              <form action={banPendingStudent} className="grid gap-4"><input type="hidden" name="id" value={record.id} /><label className="grid gap-2 text-sm font-bold">{t("banReason")}<input type="text" name="reason" maxLength={300} /></label><Button type="submit" color="destructive" size="default" className="w-full">{t("confirmBanPhone")}</Button></form>
            </AdminModal>
          </PermissionGuard>
          <PermissionGuard anyOf={["USERS_DELETE", "ALLOWLIST_EDIT"]}>
            <AdminModal title={t("deletePendingStudent")} trigger={<Button variant="outline" color="destructive" className="w-full">{t("delete")}</Button>}>
              <form action={removePendingStudent} className="grid gap-4"><input type="hidden" name="id" value={record.id} /><p className="text-sm leading-6 text-muted-foreground">{t("deletePendingStudentWarning")}</p><HoldToConfirmButton label={t("holdToDelete")} holdingLabel={t("keepHolding")} showIcon={false} className="min-h-0 h-9 w-full rounded-lg border-transparent px-3 text-sm font-medium shadow-none" /></form>
            </AdminModal>
          </PermissionGuard>
        </div>
      </section>
    </div>
  );
}

function Detail({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return <div><dt className="text-xs font-bold text-muted-foreground">{label}</dt><dd dir={mono ? "ltr" : undefined} className={`mt-1 break-all font-bold ${mono ? "font-mono text-xs" : ""}`}>{value}</dd></div>;
}
