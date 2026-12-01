import { getLocale, getTranslations } from "next-intl/server";

import { setGlobalAiEnabled, setStudentAiBlocked } from "@/actions/admin/ai-governance";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/components/ui/Button";
import { getAiGovernanceSettings } from "@/lib/ai/governance";
import { requireAdminUser } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { getAdminMetadata } from "@/lib/seo";

export async function generateMetadata() {
  return getAdminMetadata("aiGovernanceTitle");
}

export default async function AiGovernancePage() {
  const { permissions, user } = await requireAdminUser({ permission: "SETTINGS_VIEW" });
  const [t, locale, settings] = await Promise.all([
    getTranslations("AiAdmin"),
    getLocale(),
    getAiGovernanceSettings(),
  ]);
  const canEdit = user.isAdmin || permissions.can("SETTINGS_EDIT");
  const monthStart = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1));
  const [usage, studentUsage] = await Promise.all([
    prisma.aiUsageEvent.aggregate({
      where: { createdAt: { gte: monthStart } },
      _count: { _all: true },
      _sum: { totalTokens: true },
    }),
    prisma.aiUsageEvent.groupBy({
      by: ["userId"],
      where: { createdAt: { gte: monthStart }, userId: { not: null } },
      _count: { _all: true },
      _sum: { totalTokens: true },
      orderBy: { _sum: { totalTokens: "desc" } },
      take: 100,
    }),
  ]);
  const studentIds = studentUsage.map((row) => row.userId).filter((id): id is string => Boolean(id));
  const students = studentIds.length
    ? await prisma.user.findMany({
        where: { id: { in: studentIds }, isAdmin: false },
        select: { id: true, firstName: true, lastName: true, phone: true, aiBlocked: true },
      })
    : [];
  const studentById = new Map(students.map((student) => [student.id, student]));
  const number = (value: number | null | undefined) => new Intl.NumberFormat(locale).format(value ?? 0);

  return (
    <div className="space-y-6">
      <PageHeader title={t("title")} />

      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-card p-5 sm:p-6">
        <div>
          <h2 className="text-lg font-black">{t("accessTitle")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{settings.enabled ? t("aiEnabled") : t("aiPaused")}</p>
        </div>
        {canEdit && (
          <form action={setGlobalAiEnabled}>
            <input type="hidden" name="enabled" value={settings.enabled ? "false" : "true"} />
            <Button type="submit" color={settings.enabled ? "destructive" : "brand"}>
              {settings.enabled ? t("pauseForEveryone") : t("enableForEveryone")}
            </Button>
          </form>
        )}
      </section>

      <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
        <div>
          <h2 className="text-lg font-black">{t("monthlyUsageTitle")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t("calendarMonth")}</p>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-border p-4"><p className="text-xs font-bold text-muted-foreground">{t("requests")}</p><p className="mt-1 text-xl font-black">{number(usage._count._all)}</p></div>
          <div className="rounded-xl border border-border p-4"><p className="text-xs font-bold text-muted-foreground">{t("totalTokens")}</p><p className="mt-1 text-xl font-black">{number(usage._sum.totalTokens)}</p></div>
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
        <h2 className="text-lg font-black">{t("studentUsageTitle")}</h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[620px] text-start text-sm">
            <thead><tr className="border-b border-border text-xs text-muted-foreground"><th className="px-3 py-2 text-start">{t("student")}</th><th className="px-3 py-2 text-start">{t("requests")}</th><th className="px-3 py-2 text-start">{t("totalTokens")}</th><th className="px-3 py-2 text-start">{t("access")}</th><th className="px-3 py-2 text-end">{t("action")}</th></tr></thead>
            <tbody>
              {studentUsage.map((row) => {
                if (!row.userId) return null;
                const student = studentById.get(row.userId);
                if (!student) return null;
                const name = [student.firstName, student.lastName].filter(Boolean).join(" ") || t("unnamedStudent");
                const maskedPhone = `•••• ${student.phone.slice(-4)}`;
                return (
                  <tr key={row.userId} className="border-b border-border/70">
                    <td className="px-3 py-3"><span className="block font-bold">{name}</span><span dir="ltr" className="mt-0.5 block text-xs text-muted-foreground">{maskedPhone}</span></td>
                    <td className="px-3 py-3">{number(row._count._all)}</td>
                    <td className="px-3 py-3">{number(row._sum.totalTokens)}</td>
                    <td className="px-3 py-3">{student.aiBlocked ? t("blocked") : t("allowed")}</td>
                    <td className="px-3 py-3 text-end">
                      {canEdit && <form action={setStudentAiBlocked} className="inline-flex"><input type="hidden" name="userId" value={student.id} /><input type="hidden" name="blocked" value={student.aiBlocked ? "false" : "true"} /><Button type="submit" size="sm" color={student.aiBlocked ? "brand" : "destructive"}>{student.aiBlocked ? t("unblockStudent") : t("blockStudent")}</Button></form>}
                    </td>
                  </tr>
                );
              })}
              {!studentUsage.length && <tr><td colSpan={5} className="px-3 py-6 text-center text-muted-foreground">{t("noStudentUsage")}</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
