import Link from "next/link";
import { getLocale } from "next-intl/server";
import { getTranslations } from "next-intl/server";

import { deleteInstructor, renameInstructor } from "@/actions/admin/lessons";
import { AdminModal } from "@/components/admin/AdminModal";
import { AdminToggleField } from "@/components/admin/AdminToggleField";
import { PageHeader } from "@/components/admin/PageHeader";
import { AdminListFilters } from "@/components/admin/AdminListFilters";
import { HoldToConfirmButton } from "@/components/admin/HoldToConfirmButton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/Input";
import { requireAdminUser } from "@/lib/admin";
import { getCourseDisplayName } from "@/lib/course-code";
import { getAdminMetadata } from "@/lib/seo";
import prisma from "@/lib/prisma";

export async function generateMetadata() { return getAdminMetadata("instructorsTitle"); }

export default async function AdminTeachersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireAdminUser({ permission: "COURSES_VIEW" });
  const [{ q = "" }, t, courseT, locale] = await Promise.all([searchParams, getTranslations("Admin"), getTranslations("MyContent"), getLocale()]);
  const normalized = q.trim().slice(0, 100);
  const teachers = await prisma.instructor.findMany({
    where: normalized ? { OR: [{ name: { contains: normalized } }, { phone: { contains: normalized } }, { course: { shortCode: { contains: normalized } } }] } : {},
    orderBy: [{ isActive: "desc" }, { name: "asc" }, { course: { shortCode: "desc" } }],
    take: 300,
    select: { id: true, courseId: true, name: true, phone: true, subject: true, isActive: true, course: { select: { shortCode: true } }, _count: { select: { videos: true } } },
  });
  const subjectNames: Record<string, { ar: string; en: string }> = { math: { ar: "الرياضيات", en: "Mathematics" }, physics: { ar: "الفيزياء", en: "Physics" }, chemistry: { ar: "الكيمياء", en: "Chemistry" }, biology: { ar: "الأحياء", en: "Biology" } };
  const english = locale !== "ar";
  return <div className="space-y-5"><PageHeader title={english ? "Teacher management" : "إدارة المعلمين"} description={english ? "Manage teacher names, account phone numbers, and course assignments." : "إدارة أسماء المعلمين وأرقام دخولهم وإسناداتهم بين الدورات."}/><AdminListFilters query={q} placeholder={english ? "Search name, phone, or course" : "ابحث بالاسم أو الجوال أو الدورة"}/><section className="overflow-hidden rounded-2xl border border-border bg-card"><div className="hidden grid-cols-[1.2fr_1fr_1fr_auto] gap-3 border-b border-border bg-muted/30 px-4 py-3 text-xs font-black text-muted-foreground md:grid"><span>المعلم</span><span>الدورة والمادة</span><span>رقم الدخول</span><span>الإجراءات</span></div><div className="divide-y divide-border">{teachers.map((teacher)=><article key={teacher.id} className="grid gap-3 p-4 md:grid-cols-[1.2fr_1fr_1fr_auto] md:items-center"><div><p className="font-black">{teacher.name}</p><p className="mt-1 text-xs text-muted-foreground">{teacher._count.videos} فيديو</p></div><div className="text-sm font-semibold">{getCourseDisplayName(teacher.course.shortCode,(key)=>courseT(key))}<p className="mt-1 text-xs text-muted-foreground">{teacher.subject ? (subjectNames[teacher.subject]?.[english ? "en" : "ar"] ?? teacher.subject) : "بدون مادة"}</p></div><p dir="ltr" className="text-sm font-semibold">{teacher.phone ?? (english ? "Not linked" : "غير مربوط")}</p><div className="flex flex-wrap gap-2"><Button asChild variant="outline" size="sm"><Link href={`/admin/courses/${teacher.courseId}/instructors`}>{english ? "Course" : "الدورة"}</Link></Button><AdminModal title={english ? "Edit teacher" : "تعديل المعلم"} size="md" trigger={<Button size="sm" variant="outline">{t("editLabel")}</Button>}><form action={renameInstructor} className="grid gap-4"><input type="hidden" name="instructorId" value={teacher.id}/><label className="grid gap-2 text-sm font-bold">{t("instructorName")}<Input name="name" required maxLength={120} defaultValue={teacher.name}/></label><label className="grid gap-2 text-sm font-bold">{english ? "Teacher sign-in phone" : "رقم جوال دخول المعلم"}<Input name="phone" type="tel" inputMode="tel" autoComplete="tel" dir="ltr" placeholder="+9665XXXXXXXX" defaultValue={teacher.phone ?? ""}/><span className="text-xs font-normal text-muted-foreground">{english ? "Must match the phone on the teacher's platform account." : "يجب أن يطابق رقم حساب المعلم في المنصة."}</span></label><AdminToggleField name="isActive" label={t("activeLabel")} defaultChecked={teacher.isActive}/><Button type="submit" color="brand">{t("saveChanges")}</Button></form></AdminModal><AdminModal title={t("delete")} size="sm" trigger={<Button size="sm" variant="outline" color="destructive">{t("delete")}</Button>}><form action={deleteInstructor} className="grid gap-4"><input type="hidden" name="instructorId" value={teacher.id}/><HoldToConfirmButton label={t("holdToDelete")} holdingLabel={t("keepHolding")} showIcon={false}/></form></AdminModal></div></article>)}{!teachers.length&&<p className="p-10 text-center text-sm text-muted-foreground">{english ? "No teacher records found." : "لا توجد سجلات معلمين."}</p>}</div></section></div>;
}
