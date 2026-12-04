import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { AdminListFilters } from "@/components/admin/AdminListFilters";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/components/ui/button";
import { requireAdminUser } from "@/lib/admin";
import { getAdminMetadata } from "@/lib/seo";
import prisma from "@/lib/prisma";

export async function generateMetadata() { return getAdminMetadata("instructorsTitle"); }
export default async function AdminTeachersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireAdminUser({ isRootAdmin: true });
  const [{ q = "" }, t, rows] = await Promise.all([
    searchParams, getTranslations("AdminTeachers"),
    prisma.instructor.findMany({ orderBy: [{ name: "asc" }, { course: { shortCode: "desc" } }], select: { id: true, name: true, phone: true, subject: true, course: { select: { shortCode: true } }, isActive: true } }),
  ]);
  const groups = new Map<string, { id: string; name: string; phone: string | null; assignments: typeof rows }>();
  for (const row of rows) {
    const key = row.phone ?? row.id;
    const group = groups.get(key) ?? { id: row.id, name: row.name, phone: row.phone, assignments: [] };
    group.assignments.push(row);
    groups.set(key, group);
  }
  const normalized = q.trim().toLocaleLowerCase().slice(0, 80);
  const teachers = [...groups.values()].filter((teacher) => !normalized || [teacher.name, teacher.phone, ...teacher.assignments.map((item) => item.course.shortCode)].some((value) => value?.toLocaleLowerCase().includes(normalized)));
  return <div className="space-y-6"><PageHeader title={t("title")} description={t("description")}/><AdminListFilters query={q} placeholder={t("search")}/><section className="admin-data-table"><div className="admin-data-table-header hidden grid-cols-[2fr_1fr_1fr_auto] gap-4 px-5 py-3 md:grid"><span>{t("teacher")}</span><span>{t("phone")}</span><span>{t("assignments")}</span><span>{t("actions")}</span></div><div className="admin-data-table-body divide-y divide-border">{teachers.map((teacher) => <article key={teacher.id} className="admin-data-table-row grid grid-cols-[2fr_1fr_1fr_auto] gap-4 px-5 py-4 md:items-center"><p data-label={t("teacher")} className="font-black">{teacher.name}</p><p data-label={t("phone")} dir="ltr" className="text-sm">{teacher.phone ?? t("notLinked")}</p><p data-label={t("assignments")} className="text-sm">{teacher.assignments.length}</p><div data-label={t("actions")}><Button asChild size="sm" variant="outline"><Link href={`/admin/teachers/${teacher.id}`}>{t("details")}</Link></Button></div></article>)}{!teachers.length && <p className="p-10 text-center text-sm text-muted-foreground">{t("empty")}</p>}</div></section></div>;
}
