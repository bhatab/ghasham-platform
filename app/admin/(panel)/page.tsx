import { getAdminMetadata } from "@/lib/seo";
import Link from "next/link";
import { ShieldCheck, Users } from "lucide-react";
import { getTranslations } from "next-intl/server";

import type { Prisma } from "@/app/generated/prisma/client";

import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/components/ui/button";
import { requireAdminUser } from "@/lib/admin";
import prisma from "@/lib/prisma";

export async function generateMetadata() {
  return getAdminMetadata("dashboardTitle");
}

export default async function AdminDashboardPage() {
  const { user, permissions } = await requireAdminUser();
  const t = await getTranslations("Admin");

  const courseScope: Prisma.AvailableCoursesWhereInput = user.isAdmin
    ? {}
    : { activatedCourses: { some: { userId: user.id, isActive: true } } };
  const studentScope: Prisma.UserWhereInput = user.isAdmin
    ? {}
    : { activatedCourses: { some: { course: courseScope, isActive: true } } };

  const definitions = [
    permissions.can("USERS_VIEW") ? { key: "students", label: t("studentsStat"), href: "/admin/students", value: prisma.user.count({ where: { isAdmin: false, permissions: "0", ...studentScope } }) } : null,
    permissions.can("COURSES_VIEW") ? { key: "content", label: t("educationalContentCount"), href: "/admin/content", value: prisma.availableCourses.count({ where: courseScope }) } : null,
    permissions.canAny(["BOOKS_VIEW", "FILES_VIEW"]) ? { key: "books", label: t("filesStat"), href: "/admin/content", value: prisma.books.count({ where: { course: courseScope, filePath: { not: null }, curriculumId: { not: null } } }) } : null,
    permissions.can("ADMINS_VIEW") ? { key: "admins", label: t("adminsCount"), href: "/admin/admins", value: prisma.user.count({ where: { OR: [{ isAdmin: true }, { permissions: { not: "0" } }] } }) } : null,
  ].filter((item): item is NonNullable<typeof item> => Boolean(item));

  const values = await Promise.all(definitions.map((item) => item.value));

  return (
    <div className="space-y-6">
      <PageHeader title={t("dashboardTitle")} />

      {definitions.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {definitions.map((item, index) => {
            return (
              <Link key={item.key} href={item.href} className="group rounded-2xl border border-border bg-card p-5 shadow-sm transition hover:border-brand/40 hover:shadow-md">
                <p className="text-sm font-bold text-muted-foreground">{item.label}</p>
                <p className="mt-4 text-3xl font-black text-foreground">{values[index]}</p>
              </Link>
            );
          })}
        </div>
      ) : (
        <section className="rounded-2xl border border-border bg-card p-8 text-center"><ShieldCheck className="mx-auto size-8 text-brand" /><p className="mt-3 font-bold text-foreground">{t("noDashboardMetrics")}</p></section>
      )}

      <div className="flex flex-wrap gap-2">
        {permissions.can("USERS_VIEW") && <Button asChild variant="outline"><Link href="/admin/students"><Users className="size-4" />{t("students")}</Link></Button>}
        {permissions.can("COURSES_VIEW") && <Button asChild variant="outline"><Link href="/admin/content">{t("content")}</Link></Button>}
        {permissions.can("BANS_VIEW") && <Button asChild variant="outline"><Link href="/admin/bans"><ShieldCheck className="size-4" />{t("bannedUsers")}</Link></Button>}
      </div>
    </div>
  );
}
