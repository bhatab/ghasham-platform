import Link from "next/link";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";

import {
  adjustCompetitionPoints,
  resetCompetitionSeason,
  setCompetitionBan,
} from "@/actions/admin/competition";
import AvataaarsAvatar from "@/components/avatar/AvataaarsAvatar";
import { AdminActionsMenu } from "@/components/admin/AdminActionsMenu";
import { AdminModal } from "@/components/admin/AdminModal";
import { CompetitionSnapshot } from "@/components/admin/competition/CompetitionSnapshot";
import { HoldToConfirmButton } from "@/components/admin/HoldToConfirmButton";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/components/ui/button";
import { requireAdminUser } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { getAdminMetadata } from "@/lib/seo";

export async function generateMetadata() {
  return getAdminMetadata("competitionManagement");
}

export default async function AdminCompetitionPage({
  params,
  searchParams,
}: {
  params?: Promise<{ courseId?: string }>;
  searchParams: Promise<{ q?: string }>;
}) {
  const routeParams = await params;
  const resolvedCourseId = routeParams?.courseId;
  if (!resolvedCourseId) redirect("/admin");
  const [{ q = "" }, t, locale, access] = await Promise.all([
    searchParams,
    getTranslations("Admin"),
    getLocale(),
    requireAdminUser({ permission: "ADMIN_DASHBOARD_VIEW" }),
  ]);
  const course = await prisma.availableCourses.findFirst({
    where: { id: resolvedCourseId, isActive: true },
    select: { id: true },
  });
  if (!course) return null;
  const normalizedQuery = q.trim().slice(0, 80);
  const canManage = access.user.isAdmin || access.permissions.can("USERS_EDIT");
  const canReset =
    access.user.isAdmin || access.permissions.can("SETTINGS_EDIT");

  let users: Array<{
    id: string;
    firstName: string | null;
    lastName: string | null;
    phone: string;
    avatar: string | null;
    competitionBanned: boolean;
  }> = [];
  let xpMap = new Map<string, { xp: number; activityCount: number }>();
  if (normalizedQuery) {
    users = await prisma.user.findMany({
      where: {
        isAdmin: false,
        permissions: "0",
        OR: [
          { phone: { contains: normalizedQuery } },
          { firstName: { contains: normalizedQuery } },
          { lastName: { contains: normalizedQuery } },
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        firstName: true,
        lastName: true,
        phone: true,
        avatar: true,
        competitionBanned: true,
      },
    });
    const groups = users.length
      ? await prisma.studentXpEvent.groupBy({
          by: ["userId"],
          where: {
            courseId: resolvedCourseId,
            userId: { in: users.map((user) => user.id) },
          },
          _sum: { xp: true },
          _count: { id: true },
        })
      : [];
    xpMap = new Map(
      groups.map((group) => [
        group.userId,
        { xp: group._sum.xp ?? 0, activityCount: group._count.id },
      ]),
    );
  } else {
    const groups = await prisma.studentXpEvent.groupBy({
      by: ["userId"],
      where: {
        courseId: resolvedCourseId,
        user: { isActive: true, isAdmin: false, permissions: "0" },
      },
      _sum: { xp: true },
      _count: { id: true },
      orderBy: [{ _sum: { xp: "desc" } }, { userId: "asc" }],
      take: 100,
    });
    users = await prisma.user.findMany({
      where: { id: { in: groups.map((group) => group.userId) } },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        phone: true,
        avatar: true,
        competitionBanned: true,
      },
    });
    xpMap = new Map(
      groups.map((group) => [
        group.userId,
        { xp: group._sum.xp ?? 0, activityCount: group._count.id },
      ]),
    );
  }

  const entries = users
    .map((user) => ({
      ...user,
      ...(xpMap.get(user.id) ?? { xp: 0, activityCount: 0 }),
      name:
        [user.firstName, user.lastName].filter(Boolean).join(" ") || user.phone,
    }))
    .sort((a, b) => b.xp - a.xp || a.name.localeCompare(b.name));
  let rank = 0;
  const ranked = entries.map((entry) => ({
    ...entry,
    rank: entry.competitionBanned ? null : ++rank,
  }));
  const [participants, xpAggregate] = await Promise.all([
    prisma.user.count({
      where: {
        isActive: true,
        isAdmin: false,
        permissions: "0",
        competitionBanned: false,
        xpEvents: { some: { courseId: resolvedCourseId } },
      },
    }),
    prisma.studentXpEvent.aggregate({
      where: {
        courseId: resolvedCourseId,
        user: {
          isActive: true,
          isAdmin: false,
          permissions: "0",
          competitionBanned: false,
        },
      },
      _sum: { xp: true },
    }),
  ]);
  const numberFormatter = new Intl.NumberFormat(
    locale === "ar" ? "ar-SA-u-nu-latn" : "en-US",
  );
  const snapshotEntries = ranked
    .flatMap((entry) =>
      entry.rank == null
        ? []
        : [
            {
              rank: entry.rank,
              userId: entry.id,
              name: entry.name,
              avatar: entry.avatar,
              xp: entry.xp,
            },
          ],
    )
    .slice(0, 10);

  return (
    <div className="space-y-6">
      <PageHeader title={t("competitionManagement")} />
      <section className="grid gap-3 sm:grid-cols-3">
        <Stat
          label={t("competitionParticipants")}
          value={numberFormatter.format(participants)}
        />
        <Stat
          label={t("competitionTotalXp")}
          value={numberFormatter.format(xpAggregate._sum.xp ?? 0)}
        />
        <Stat
          label={t("competitionTopScore")}
          value={numberFormatter.format(snapshotEntries[0]?.xp ?? 0)}
        />
      </section>

      <CompetitionSnapshot
        entries={snapshotEntries}
        labels={{
          title: t("competitionSnapshotTitle"),
          subtitle: t("competitionSnapshotSubtitle"),
          topCount: t("competitionSnapshotCount"),
          save: t("saveCompetitionImage"),
          saving: t("savingCompetitionImage"),
          xp: "XP",
        }}
      />

      <div className="flex items-center gap-3">
        <form method="get" className="flex w-full max-w-3xl gap-3">
          <input type="hidden" name="courseId" value={resolvedCourseId} />
          <input
            name="q"
            defaultValue={q}
            placeholder={t("searchCompetitionStudents")}
            className="min-w-0 flex-1"
          />
          <Button type="submit" color="brand" className="h-[42px] shrink-0">
            {t("search")}
          </Button>
        </form>
      </div>
      <section className="admin-data-table">
        <div className="admin-data-table-header hidden grid-cols-[5rem_minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,.8fr)_minmax(0,.8fr)_4rem] gap-4 px-5 py-3 md:grid">
          <span>{t("competitionRank")}</span>
          <span>{t("nameColumn")}</span>
          <span>{t("phoneColumn")}</span>
          <span>{t("xpPoints")}</span>
          <span>{t("statusColumn")}</span>
          <span>{t("actionsColumn")}</span>
        </div>
        <div className="admin-data-table-body divide-y divide-border">
          {ranked.map((entry) => (
            <article
              key={entry.id}
              className="admin-data-table-row grid grid-cols-[5rem_minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,.8fr)_minmax(0,.8fr)_4rem] gap-4 px-5 py-4 md:items-center"
            >
              <p data-label={t("competitionRank")} className="font-black">
                {entry.rank ?? "—"}
              </p>
              <div
                data-label={t("nameColumn")}
                className="flex min-w-0 items-center gap-3"
              >
                <span className="size-10 shrink-0 overflow-hidden rounded-full bg-muted">
                  <AvataaarsAvatar avatar={entry.avatar} decorative />
                </span>
                <span className="truncate font-black">{entry.name}</span>
              </div>
              <p
                data-label={t("phoneColumn")}
                dir="ltr"
                className="text-sm text-muted-foreground"
              >
                {entry.phone}
              </p>
              <p data-label={t("xpPoints")} className="font-black tabular-nums">
                {numberFormatter.format(entry.xp)} XP
              </p>
              <div data-label={t("statusColumn")}>
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-black ${entry.competitionBanned ? "bg-destructive/10 text-destructive" : "bg-success/10 text-success"}`}
                >
                  {entry.competitionBanned
                    ? t("competitionBanned")
                    : t("competitionActive")}
                </span>
              </div>
              <div
                data-label={t("actionsColumn")}
                className="admin-table-cell-actions"
              >
                <AdminActionsMenu label={t("actionsColumn")}>
                  <Button asChild size="sm" variant="ghost">
                    <Link href={`/admin/students/${entry.id}`}>
                      {t("openStudent")}
                    </Link>
                  </Button>
                  {canManage && (
                    <AdminModal
                      title={t("adjustCompetitionPoints")}
                      size="sm"
                      trigger={
                        <Button size="sm" variant="ghost">
                          {t("adjustCompetitionPoints")}
                        </Button>
                      }
                    >
                      <form
                        action={adjustCompetitionPoints}
                        className="grid gap-4"
                      >
                        <input type="hidden" name="userId" value={entry.id} />
                        <input
                          type="hidden"
                          name="courseId"
                          value={resolvedCourseId}
                        />
                        <label className="grid gap-2 text-sm font-bold">
                          <span>{t("pointsAmount")}</span>
                          <input
                            name="points"
                            type="text"
                            inputMode="numeric"
                            pattern="[0-9]+"
                            required
                            dir="ltr"
                          />
                        </label>
                        <label className="grid gap-2 text-sm font-bold">
                          <span>{t("pointsAction")}</span>
                          <select name="mode" defaultValue="add">
                            <option value="add">{t("addPoints")}</option>
                            <option value="remove">{t("removePoints")}</option>
                          </select>
                        </label>
                        <label className="grid gap-2 text-sm font-bold">
                          <span>{t("reasonOptional")}</span>
                          <input name="reason" maxLength={240} />
                        </label>
                        <Button type="submit" color="brand">
                          {t("saveChanges")}
                        </Button>
                      </form>
                    </AdminModal>
                  )}
                  {canManage && (
                    <form action={setCompetitionBan}>
                      <input type="hidden" name="userId" value={entry.id} />
                      <input
                        type="hidden"
                        name="courseId"
                        value={resolvedCourseId}
                      />
                      <input
                        type="hidden"
                        name="banned"
                        value={String(!entry.competitionBanned)}
                      />
                      <Button
                        type="submit"
                        size="sm"
                        variant="ghost"
                        color={
                          entry.competitionBanned ? "brand" : "destructive"
                        }
                      >
                        {entry.competitionBanned
                          ? t("unbanFromCompetition")
                          : t("banFromCompetition")}
                      </Button>
                    </form>
                  )}
                </AdminActionsMenu>
              </div>
            </article>
          ))}
          {ranked.length === 0 && (
            <p className="p-10 text-center text-sm text-muted-foreground">
              {t("noCompetitionStudents")}
            </p>
          )}
        </div>
      </section>

      {canReset && (
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-destructive/25 bg-destructive/[0.04] p-5">
          <div>
            <h2 className="font-black text-destructive">
              {t("endCompetitionSeason")}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {t("endCompetitionSeasonHint")}
            </p>
          </div>
          <AdminModal
            title={t("endCompetitionSeason")}
            size="sm"
            trigger={
              <Button variant="outline" color="destructive">
                {t("endSeason")}
              </Button>
            }
          >
            <form action={resetCompetitionSeason} className="grid gap-4">
              <input type="hidden" name="confirmation" value="RESET" />
              <input type="hidden" name="courseId" value={resolvedCourseId} />
              <p className="text-sm text-muted-foreground">
                {t("endCompetitionSeasonConfirm")}
              </p>
              <HoldToConfirmButton
                label={t("holdToResetSeason")}
                holdingLabel={t("keepHolding")}
                showIcon={false}
              />
            </form>
          </AdminModal>
        </section>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <article className="rounded-2xl border border-border bg-card p-4">
      <p className="text-xs font-bold text-muted-foreground">{label}</p>
      <p className="mt-2 text-2xl font-black">{value}</p>
    </article>
  );
}
