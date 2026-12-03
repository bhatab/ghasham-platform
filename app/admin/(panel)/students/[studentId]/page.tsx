import type { ReactNode } from "react";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { getAccessCourseOptions } from "@/actions/admin/access/read";
import { banRegisteredStudent, deleteStudent, toggleStudentActive, unbanRegisteredStudent } from "@/actions/admin/users/write";
import { setCourseQuestionPermission, setStudentQuestionPermissionAllCourses } from "@/actions/admin/enrollments/write";
import { AdminBackButton } from "@/components/admin/AdminBackButton";
import { AdminModal } from "@/components/admin/AdminModal";
import { StudentProfileEditForm } from "@/components/admin/StudentProfileEditForm";
import { AdminStudentAvatarSettings } from "@/components/admin/AdminStudentAvatarSettings";
import { StudentRecordsLazy } from "@/components/admin/StudentRecordsLazy";
import AvataaarsAvatar from "@/components/avatar/AvataaarsAvatar";
import { HoldToConfirmButton } from "@/components/admin/HoldToConfirmButton";
import { PageHeader } from "@/components/admin/PageHeader";
import { RecordDetail as Detail } from "@/components/admin/RecordDetail";
import { PermissionGuard } from "@/components/admin/PermissionGuard";
import { Button } from "@/components/ui/button";
import { getDateLocale } from "@/i18n/format";
import { getPhoneFieldDefaults } from "@/lib/phone";
import { getAdminMetadata } from "@/lib/seo";
import { requireAdminUser } from "@/lib/admin";
import { getCourseDisplayName } from "@/lib/course-code";
import prisma from "@/lib/prisma";

export async function generateMetadata() {
  return getAdminMetadata("studentDetailsPage");
}

type TabKey = "data" | "devices" | "content" | "downloads" | "tests" | "activity" | "orders" | "security" | "audit";

const tabKeys: TabKey[] = ["data", "devices", "content", "downloads", "tests", "activity", "orders", "security", "audit"];

export default async function AdminStudentDetailsPage({
  params,
  searchParams,
}: {
  params: Promise<{ studentId: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { studentId } = await params;
  const { tab: requestedTab = "data" } = await searchParams;
  const tab = tabKeys.includes(requestedTab as TabKey) ? requestedTab as TabKey : "data";
  const { user: actor } = await requireAdminUser({ permission: "USERS_VIEW" });
  const [t, courseT, profileT, locale, contents] = await Promise.all([
    getTranslations("Admin"),
    getTranslations("MyContent"),
    getTranslations("Profile"),
    getLocale(),
    getAccessCourseOptions(),
  ]);
  const scopedCourseIds = contents.map((content) => content.id);
  const courseNames = new Map(contents.map((content) => [content.shortCode, getCourseDisplayName(content.shortCode, (key) => courseT(key))]));

  const student = await prisma.user.findFirst({
    where: {
      id: studentId,
      isAdmin: false,
      permissions: "0",
      ...(!actor.isAdmin ? { activatedCourses: { some: { courseId: { in: scopedCourseIds }, isActive: true } } } : {}),
    },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      phone: true,
      avatar: true,
      gender: true,
      isActive: true,
      preferredLocale: true,
      onboardingStep: true,
      onboardingCompletedAt: true,
      deletionRequestedAt: true,
      deletionScheduledFor: true,
      createdAt: true,
      updatedAt: true,
      refreshTokens: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { id: true, createdAt: true },
      },
      activatedCourses: {
        where: actor.isAdmin ? {} : { courseId: { in: scopedCourseIds } },
        orderBy: { activatedAt: "desc" },
        select: { id: true, isActive: true, canSubmitQuestions: true, activatedAt: true, periodOneExamDate: true, periodTwoExamDate: true, course: { select: { id: true, shortCode: true } } },
      },
      _count: { select: { bookDownloads: true, trainingTests: true, lessonProgress: true, xpEvents: true, reviewBoxes: true } },
    },
  });
  if (!student) notFound();

  const [ban, activeSessionCount] = await Promise.all([
    prisma.bannedUsers.findUnique({ where: { phone: student.phone }, select: { phone: true, reason: true, createdAt: true, updatedAt: true } }),
    prisma.refreshToken.count({ where: { userId: student.id, isRevoked: false, expiresAt: { gt: new Date() } } }),
  ]);
  const storeOrders = tab === "orders" ? await prisma.storeOrder.findMany({ where: { userId: student.id, ...(!actor.isAdmin ? { courseShortCode: { in: contents.map((content) => content.shortCode) } } : {}) }, orderBy: { createdAt: "desc" }, take: 100, select: { invoiceNumber: true, productTitle: true, totalHalalas: true, status: true, createdAt: true } }) : [];

  const formatDateTime = (date: Date | null | undefined) => date
    ? new Intl.DateTimeFormat(getDateLocale(locale), { dateStyle: "medium", timeStyle: "short" }).format(date)
    : "—";
  const status = student.deletionScheduledFor ? "scheduled_delete" : student.isActive ? "active" : "inactive";
  const lastLogin = student.refreshTokens[0]?.createdAt ?? null;
  const displayName = [student.firstName, student.lastName].filter(Boolean).join(" ") || student.phone;
  const phoneDefaults = getPhoneFieldDefaults(student.phone);
  const languageLabel = student.preferredLocale === "en" ? t("languageEnglish") : t("languageArabic");
  const onboardingLabel = student.onboardingCompletedAt
    ? t("completed")
    : t("onboardingStepReadable", { step: student.onboardingStep });
  const canSendQuestionsAnywhere = student.activatedCourses.some((enrollment) => enrollment.canSubmitQuestions);

  const tabs: Array<{ key: TabKey; label: string }> = [
    { key: "data", label: t("tabStudentData") },
    { key: "devices", label: t("tabDevices") },
    { key: "content", label: t("tabContent") },
    { key: "downloads", label: t("tabDownloads") },
    { key: "tests", label: t("tabTests") },
    { key: "activity", label: t("tabActivity") },
    { key: "orders", label: t("tabOrders") },
    { key: "security", label: t("tabSecurity") },
    { key: "audit", label: t("tabAudit") },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${t("studentDetailsPage")} — ${displayName}`}
        actions={<AdminBackButton href="/admin/students" label={t("backToStudents")} />}
      />

      <section className="rounded-2xl border border-border bg-card p-4 sm:p-5">
        <div className="flex min-w-0 items-center gap-4 lg:min-w-[280px]">
          <div className="size-16 shrink-0 overflow-hidden rounded-2xl border border-border bg-muted sm:size-20">
            <AvataaarsAvatar avatar={student.avatar} alt={t("studentAvatarAlt")} />
          </div>
          <PermissionGuard permission="USERS_EDIT">
            <AdminStudentAvatarSettings
              userId={student.id}
              avatar={student.avatar}
              labels={{
                title: profileT("changeAvatar"), changeAvatar: profileT("changeAvatar"), removeAvatar: profileT("removeAvatar"),
                saved: profileT("avatarSaved"), removed: profileT("avatarRemoved"), failed: profileT("updateFailed"),
                skin: profileT("avatarSkin"), hair: profileT("avatarHair"), headHair: profileT("avatarHeadHair"), hairColor: profileT("avatarHairColor"), headwearColor: profileT("avatarHeadwearColor"), faceFeatures: profileT("avatarFaceFeatures"), appearance: profileT("avatarAppearance"), eyes: profileT("avatarEyes"), eyebrows: profileT("avatarEyebrows"), mouth: profileT("avatarMouth"), facialHair: profileT("avatarFacialHair"), accessories: profileT("avatarAccessory"), clothes: profileT("avatarOutfit"), clothesColor: profileT("avatarOutfitColor"), background: profileT("avatarBackground"), randomize: profileT("randomizeAvatar"), save: profileT("saveAvatar"), cancel: profileT("cancel")
              }}
            />
          </PermissionGuard>
          <div className="min-w-0">
            <p className="truncate text-lg font-black text-foreground">{displayName}</p>
            <p dir="ltr" className="mt-1 text-sm font-medium text-muted-foreground">{student.phone}</p>
          </div>
        </div>

      </section>

      <nav className="flex gap-2 overflow-x-auto rounded-2xl border border-border bg-card p-2" aria-label={t("studentDetailsPage")}>
        {tabs.map((item) => (
          <Link
            key={item.key}
            href={item.key === "data" ? `/admin/students/${student.id}` : `/admin/students/${student.id}?tab=${item.key}`}
            className={`shrink-0 rounded-xl px-3.5 py-2 text-sm font-bold transition ${tab === item.key ? "bg-brand text-white" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}
          >
            {item.label}
          </Link>
        ))}
      </nav>

      {tab === "data" && (
        <section className="grid gap-4 lg:grid-cols-2">
          <Card title={t("studentOverview")}>
            <PermissionGuard permission="USERS_EDIT">
              <div className="mb-4 flex justify-end">
                <AdminModal
                  title={t("editStudentData")}
                  size="lg"
                  autoCloseOnSubmit={false}
                  trigger={<Button variant="outline">{t("editStudentData")}</Button>}
                >
                  <StudentProfileEditForm
                    student={{
                      id: student.id,
                      firstName: student.firstName,
                      lastName: student.lastName,
                      gender: student.gender,
                      preferredLocale: student.preferredLocale,
                    }}
                    phoneDefaults={phoneDefaults}
                    labels={{
                      firstName: t("firstNameColumn"),
                      lastName: t("lastNameColumn"),
                      phone: t("phoneColumn"),
                      country: t("phoneCountry"),
                      gender: t("genderColumn"),
                      male: t("genderMale"),
                      female: t("genderFemale"),
                      unspecified: t("unspecified"),
                      language: t("preferredLocale"),
                      arabic: t("languageArabic"),
                      english: t("languageEnglish"),
                      save: t("saveChanges"),
                      saving: t("savingChanges"),
                      phoneConflict: t("studentPhoneConflict"),
                      updateFailed: t("studentUpdateFailed"),
                    }}
                  />
                </AdminModal>
              </div>
            </PermissionGuard>
            <dl className="grid gap-4 sm:grid-cols-2">
              <Detail label={t("firstNameColumn")} value={student.firstName || "—"} />
              <Detail label={t("lastNameColumn")} value={student.lastName || "—"} />
              <Detail label={t("studentNumber")} value={student.phone} mono />
              <Detail label={t("genderColumn")} value={student.gender === "male" ? t("genderMale") : student.gender === "female" ? t("genderFemale") : t("unspecified")} />
              <Detail label={t("accountStatus")} value={status === "scheduled_delete" ? t("statusScheduledDelete") : status === "active" ? t("statusActiveMasculine") : t("statusInactiveMasculine")} />
              <Detail label={t("lastLoginColumn")} value={formatDateTime(lastLogin)} />
              <Detail label={t("registeredAt")} value={formatDateTime(student.createdAt)} />
              <Detail label={t("preferredLocale")} value={languageLabel} />
              <Detail label={t("onboardingStatus")} value={onboardingLabel} />
              <Detail label={t("updatedAt")} value={formatDateTime(student.updatedAt)} />
              <Detail label={t("deletionRequestedAt")} value={student.deletionRequestedAt ? t("deletionRequestExists") : t("deletionRequestMissing")} />
              <Detail label={t("deletionScheduledFor")} value={formatDateTime(student.deletionScheduledFor)} />
            </dl>
            <details className="mt-5 rounded-xl border border-border bg-muted/20 px-3 py-2">
              <summary className="cursor-pointer select-none text-sm font-bold text-muted-foreground hover:text-foreground">{t("technicalDetails")}</summary>
              <div className="mt-3"><Detail label={t("studentId")} value={student.id} mono /></div>
            </details>
          </Card>
          <Card title={t("studentOverview")}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Metric label={t("activeSessions")} value={activeSessionCount} />
              <Metric label={t("downloadsColumn")} value={student._count.bookDownloads} />
              <Metric label={t("tabTests")} value={student._count.trainingTests} />
              <Metric label={t("lessonProgressTab")} value={student._count.lessonProgress} />
              <Metric label={t("xpActivity")} value={student._count.xpEvents} />
              <Metric label={t("reviewBoxesLabel")} value={student._count.reviewBoxes} />
            </div>
          </Card>
        </section>
      )}

      {tab === "orders" && <section className="rounded-2xl border border-border bg-card p-4 sm:p-5"><h2 className="text-lg font-black">{t("tabOrders")}</h2><div className="mt-4 divide-y divide-border">{storeOrders.map((order) => <div key={order.invoiceNumber} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="font-bold">{order.productTitle}</p><p dir="ltr" className="mt-1 text-xs text-muted-foreground">{order.invoiceNumber} · {formatDateTime(order.createdAt)}</p></div><div className="flex items-center gap-3"><span className="text-sm font-black">{order.totalHalalas === 0 ? t("freeOrder") : `${(order.totalHalalas / 100).toFixed(2)} ﷼`} · {order.status}</span><Link href={`/orders/${encodeURIComponent(order.invoiceNumber)}/invoice`} className="rounded-lg border border-border px-3 py-2 text-xs font-bold text-brand">{t("viewInvoice")}</Link></div></div>)}{!storeOrders.length && <p className="py-8 text-center text-sm text-muted-foreground">{t("noOrders")}</p>}</div></section>}

      {tab === "devices" && (<Card title={t("allSessions")}><StudentRecordsLazy studentId={student.id} kind="devices" /></Card>)}

      {tab === "content" && (
        <Card title={t("tabContent")}>
          <div className="grid gap-3 md:grid-cols-2">
            {student.activatedCourses.map((enrollment) => (
              <div key={enrollment.id} className="rounded-xl border border-border p-4">
                <div className="flex items-center justify-between gap-3">
                  <p className="font-black">{courseNames.get(enrollment.course.shortCode) ?? enrollment.course.shortCode}</p>
                  <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${enrollment.isActive ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"}`}>{enrollment.isActive ? t("statusActiveMasculine") : t("statusInactiveMasculine")}</span>
                </div>
                <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
                  <Detail label={t("activationDate")} value={formatDateTime(enrollment.activatedAt)} />
                  <Detail label={t("questionSending")} value={enrollment.canSubmitQuestions ? t("questionSendingAllowed") : t("questionSendingBlocked")} />
                  <Detail label={t("periodOneExamDateLabel")} value={formatDateTime(enrollment.periodOneExamDate)} />
                  <Detail label={t("periodTwoExamDateLabel")} value={formatDateTime(enrollment.periodTwoExamDate)} />
                </dl>
                <PermissionGuard permission="ENROLLMENTS_EDIT">
                  <form action={setCourseQuestionPermission} className="mt-3">
                    <input type="hidden" name="enrollmentId" value={enrollment.id} />
                    <input type="hidden" name="courseId" value={enrollment.course.id} />
                    <input type="hidden" name="canSubmitQuestions" value={String(!enrollment.canSubmitQuestions)} />
                    <Button type="submit" size="sm" variant="outline" color={enrollment.canSubmitQuestions ? "destructive" : "brand"}>{enrollment.canSubmitQuestions ? t("blockQuestionSending") : t("allowQuestionSending")}</Button>
                  </form>
                </PermissionGuard>
              </div>
            ))}
            {student.activatedCourses.length === 0 && <Empty text={t("noCourses")} />}
          </div>
        </Card>
      )}

      {tab === "downloads" && (<Card title={t("tabDownloads")}><StudentRecordsLazy studentId={student.id} kind="downloads" courseNames={Object.fromEntries(courseNames)} /></Card>)}

      {tab === "tests" && (<Card title={t("tabTests")}><StudentRecordsLazy studentId={student.id} kind="tests" courseNames={Object.fromEntries(courseNames)} /></Card>)}

      {tab === "activity" && (<div className="grid gap-4 xl:grid-cols-2"><Card title={t("lessonProgressTab")}><StudentRecordsLazy studentId={student.id} kind="lessons" courseNames={Object.fromEntries(courseNames)} /></Card><Card title={t("xpActivity")}><StudentRecordsLazy studentId={student.id} kind="xp" /></Card><Card title={t("reviewBoxesLabel")}><StudentRecordsLazy studentId={student.id} kind="reviews" /></Card></div>)}

      {tab === "security" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title={t("securitySummary")}>
            <dl className="grid gap-4 sm:grid-cols-2">
              <Detail label={t("accountStatus")} value={status === "scheduled_delete" ? t("statusScheduledDelete") : student.isActive ? t("statusActiveMasculine") : t("statusInactiveMasculine")} />
              <Detail label={t("phoneBanState")} value={ban ? t("bannedState") : t("notBannedState")} />
              <Detail label={t("banCreatedAt")} value={formatDateTime(ban?.createdAt)} />
              <Detail label={t("banReason")} value={ban?.reason || t("noBanReason")} />
              <Detail label={t("questionSending")} value={canSendQuestionsAnywhere ? t("questionSendingAllowed") : t("questionSendingBlocked")} />
              <Detail label={t("deletionRequestedAt")} value={formatDateTime(student.deletionRequestedAt)} />
              <Detail label={t("deletionScheduledFor")} value={formatDateTime(student.deletionScheduledFor)} />
            </dl>
          </Card>
          <Card title={t("dangerZone")}>
            <div className="grid gap-3">
              <PermissionGuard permission="USERS_EDIT">
                {!ban && !student.deletionScheduledFor && <AdminModal title={student.isActive ? t("disableAccount") : t("enableAccount")} size="sm" trigger={<Button variant="outline" color={student.isActive ? "destructive" : "brand"} className="w-full">{student.isActive ? t("disableAccount") : t("enableAccount")}</Button>}><form action={toggleStudentActive} className="grid gap-4"><input type="hidden" name="userId" value={student.id} /><input type="hidden" name="isActive" value={String(!student.isActive)} /><p className="text-sm leading-6 text-muted-foreground">{student.isActive ? t("disableAccountWarning") : t("enableAccountWarning")}</p><Button type="submit" color={student.isActive ? "destructive" : "brand"} className="w-full">{student.isActive ? t("disableAccount") : t("enableAccount")}</Button></form></AdminModal>}
              </PermissionGuard>
              <PermissionGuard permission="USERS_EDIT">
                {student.activatedCourses.length > 0 && <form action={setStudentQuestionPermissionAllCourses}><input type="hidden" name="userId" value={student.id} /><input type="hidden" name="canSubmitQuestions" value={String(!canSendQuestionsAnywhere)} /><Button type="submit" variant="outline" color={canSendQuestionsAnywhere ? "destructive" : "brand"} className="w-full">{canSendQuestionsAnywhere ? t("blockStudentQuestionSending") : t("allowStudentQuestionSending")}</Button></form>}
              </PermissionGuard>
              <PermissionGuard permission="BANS_EDIT">
                {ban ? <form action={unbanRegisteredStudent}><input type="hidden" name="userId" value={student.id} /><Button type="submit" variant="outline" className="w-full">{t("unbanPhoneNumber")}</Button></form> : <AdminModal title={t("banPhoneNumber")} trigger={<Button variant="outline" color="destructive" className="w-full">{t("banPhoneNumber")}</Button>}><form action={banRegisteredStudent} className="grid gap-4"><input type="hidden" name="userId" value={student.id} /><label className="grid gap-2 text-sm font-bold">{t("banReason")}<input type="text" name="reason" maxLength={300} /></label><Button type="submit" color="destructive" size="default" className="w-full">{t("confirmBanPhone")}</Button></form></AdminModal>}
              </PermissionGuard>
              <PermissionGuard permission="USERS_DELETE">
                <AdminModal title={t("deleteStudent")} trigger={<Button variant="outline" color="destructive" className="w-full">{t("delete")}</Button>}><form action={deleteStudent} className="grid gap-4"><input type="hidden" name="userId" value={student.id} /><input type="hidden" name="confirmation" value="DELETE" /><p className="text-sm leading-6 text-muted-foreground">{t("deleteStudentPermanentWarning")}</p><HoldToConfirmButton label={t("holdToDelete")} holdingLabel={t("keepHolding")} showIcon={false} className="min-h-0 h-9 w-full rounded-lg border-transparent px-3 text-sm font-medium shadow-none" /></form></AdminModal>
              </PermissionGuard>
            </div>
          </Card>
        </div>
      )}

      {tab === "audit" && (<Card title={t("tabAudit")}><StudentRecordsLazy studentId={student.id} kind="audit" /></Card>)}
    </div>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return <section className="rounded-2xl border border-border bg-card p-4 sm:p-5"><h2 className="mb-4 text-base font-black">{title}</h2>{children}</section>;
}


function Metric({ label, value }: { label: string; value: number }) {
  return <div className="rounded-xl border border-border bg-muted/20 p-4"><p className="text-xs font-bold text-muted-foreground">{label}</p><strong className="mt-2 block text-2xl font-black">{value}</strong></div>;
}

function Empty({ text }: { text: string }) {
  return <p className="p-5 text-center text-sm text-muted-foreground">{text}</p>;
}

