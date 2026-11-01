import type { ReactNode } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { getTranslations } from "next-intl/server";

import {
  deleteSallaConnection,
  promotePendingSalla,
} from "@/actions/admin/settings/integrations";
import { deleteTelegramBot } from "@/actions/admin/telegram";
import { AdminModal } from "@/components/admin/AdminModal";
import { AdminPagination } from "@/components/admin/AdminPagination";
import { HoldToConfirmButton } from "@/components/admin/HoldToConfirmButton";
import { PageHeader } from "@/components/admin/PageHeader";
import { TelegramBotCreateForm } from "@/components/admin/settings/TelegramBotCreateForm";
import { Button } from "@/components/ui/Button";
import { requireAdminUser } from "@/lib/admin";
import { getCourseDisplayName } from "@/lib/course-code";
import prisma from "@/lib/prisma";
import { getAdminMetadata } from "@/lib/seo";
import { checkAuthenticaBalanceAndAlert } from "@/lib/authentica";

export async function generateMetadata() {
  return getAdminMetadata("settingsTitle");
}

export default async function AdminSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ botPage?: string }>;
}) {
  const { permissions, user } = await requireAdminUser({
    permission: "SETTINGS_VIEW",
  });
  const { botPage: botPageParam = "1" } = await searchParams;
  const botPage = Math.max(1, Number.parseInt(botPageParam, 10) || 1);
  const botPageSize = 20;
  const [
    t,
    courseT,
    currentSalla,
    pendingSalla,
    balance,
    bots,
    botCount,
    courses,
  ] = await Promise.all([
    getTranslations("Admin"),
    getTranslations("MyContent"),
    prisma.apiTokens.findUnique({
      where: { service: "salla" },
      select: { expiresAt: true, updatedAt: true },
    }),
    prisma.apiTokens.findUnique({
      where: { service: "salla_pending" },
      select: { expiresAt: true, updatedAt: true },
    }),
    checkAuthenticaBalanceAndAlert(),
    prisma.telegramBot.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        username: true,
        type: true,
        isActive: true,
        course: { select: { shortCode: true } },
        _count: { select: { groups: true, teacherIdentities: true } },
      },
      skip: (botPage - 1) * botPageSize,
      take: botPageSize,
    }),
    prisma.telegramBot.count(),
    prisma.availableCourses.findMany({
      where: user.isAdmin
        ? undefined
        : { activatedCourses: { some: { userId: user.id, isActive: true } } },
      orderBy: { shortCode: "asc" },
      select: { id: true, shortCode: true },
      take: 100,
    }),
  ]);
  const canEdit = user.isAdmin || permissions.can("SETTINGS_EDIT");
  const botTotalPages = Math.max(1, Math.ceil(botCount / botPageSize));
  const courseOptions = courses.map((course) => ({
    id: course.id,
    label: getCourseDisplayName(course.shortCode, (key) => courseT(key)),
  }));
  const typeLabel = (type: string) =>
    type === "questions"
      ? t("telegramQuestionsBot")
      : type === "contact"
        ? t("telegramContactBot")
        : type === "teacher"
          ? t("telegramTeacherBot")
          : t("telegramSupervisorBot");

  return (
    <div className="space-y-6">
      <PageHeader title={t("settingsTitle")} />

      <section className="rounded-2xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-black text-foreground">
              {t("sallaIntegration")}
            </h2>
          </div>
          <StatusBadge
            active={Boolean(
              currentSalla && currentSalla.expiresAt > new Date(),
            )}
            activeText={t("connected")}
            inactiveText={t("notConnected")}
          />
        </div>
        <div className="mt-5 grid gap-4 lg:grid-cols-2">
          <ConnectionCard
            title={t("currentConnection")}
            exists={Boolean(currentSalla)}
            expiresAt={currentSalla?.expiresAt ?? null}
            updatedAt={currentSalla?.updatedAt ?? null}
            empty={t("noCurrentConnection")}
            updatedLabel={t("updatedAt")}
            expiresLabel={t("tokenExpiresAt")}
          >
            {canEdit && currentSalla && (
              <AdminModal
                title={t("deleteCurrentConnection")}
                size="sm"
                trigger={
                  <Button variant="outline" color="destructive">
                    {t("delete")}
                  </Button>
                }
              >
                <form action={deleteSallaConnection} className="grid gap-4">
                  <input type="hidden" name="target" value="current" />
                  <p className="text-sm text-muted-foreground">
                    {t("deleteSallaWarning")}
                  </p>
                  <HoldToConfirmButton
                    label={t("holdToDelete")}
                    holdingLabel={t("keepHolding")}
                    showIcon={false}
                  />
                </form>
              </AdminModal>
            )}
          </ConnectionCard>
          {pendingSalla && (
            <ConnectionCard
              title={t("pendingConnection")}
              exists
              expiresAt={pendingSalla.expiresAt}
              updatedAt={pendingSalla.updatedAt}
              empty={t("noPendingConnection")}
              updatedLabel={t("updatedAt")}
              expiresLabel={t("tokenExpiresAt")}
            >
              {canEdit && (
                <div className="flex flex-wrap gap-2">
                  <form action={promotePendingSalla}>
                    <Button type="submit" color="brand">
                      {currentSalla
                        ? t("replaceCurrentConnection")
                        : t("makeCurrentConnection")}
                    </Button>
                  </form>
                  <AdminModal
                    title={t("deletePendingConnection")}
                    size="sm"
                    trigger={
                      <Button variant="outline" color="destructive">
                        {t("delete")}
                      </Button>
                    }
                  >
                    <form action={deleteSallaConnection} className="grid gap-4">
                      <input type="hidden" name="target" value="pending" />
                      <HoldToConfirmButton
                        label={t("holdToDelete")}
                        holdingLabel={t("keepHolding")}
                        showIcon={false}
                      />
                    </form>
                  </AdminModal>
                </div>
              )}
            </ConnectionCard>
          )}
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-black">{t("smsBalanceTitle")}</h2>
          </div>
          <p className="text-2xl font-black tabular-nums">
            {balance.balance === null
              ? "—"
              : balance.balance.toLocaleString("en-US")}
          </p>
        </div>
        {!balance.configured && (
          <p className="mt-3 text-sm font-bold text-amber-700">
            {t("smsBalanceNotConfigured")}
          </p>
        )}
      </section>

      <section className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-3 p-5">
          <div>
            <h2 className="text-lg font-black">{t("telegramBots")}</h2>
          </div>
          {canEdit && (
            <AdminModal
              title={t("createTelegramBot")}
              size="lg"
              autoCloseOnSubmit={false}
              trigger={
                <Button color="brand">
                  <Plus className="size-4" />
                  {t("createTelegramBot")}
                </Button>
              }
            >
              <TelegramBotCreateForm
                courses={courseOptions}
                copy={{
                  name: t("botName"),
                  token: t("botToken"),
                  type: t("botType"),
                  questions: t("telegramQuestionsBot"),
                  contact: t("telegramContactBot"),
                  teacher: t("telegramTeacherBot"),
                  supervisor: t("telegramSupervisorBot"),
                  course: t("educationalContent"),
                  create: t("create"),
                  help: t("botFatherHelp"),
                  botFather: t("openBotFather"),
                  suggested: t("botSuggestedProfile"),
                  privateNote: t("botPrivateNote"),
                  invalid: t("invalidBotToken"),
                  courseRequired: t("botCourseRequired"),
                  webhookFailed: t("botWebhookFailed"),
                  suggestedName: t("botSuggestedName"),
                  suggestedUsername: t("botSuggestedUsername"),
                  suggestedDescription: t("botSuggestedDescription"),
                  suggestedPhoto: t("botSuggestedPhoto"),
                  questionsProfile: {
                    name: t("botQuestionsSuggestedName"),
                    username: t("botQuestionsSuggestedUsername"),
                    description: t("botQuestionsSuggestedDescription"),
                    photo: t("botQuestionsSuggestedPhoto"),
                  },
                  contactProfile: {
                    name: t("botContactSuggestedName"),
                    username: t("botContactSuggestedUsername"),
                    description: t("botContactSuggestedDescription"),
                    photo: t("botContactSuggestedPhoto"),
                  },
                  teacherProfile: {
                    name: t("botTeacherSuggestedName"),
                    username: t("botTeacherSuggestedUsername"),
                    description: t("botTeacherSuggestedDescription"),
                    photo: t("botTeacherSuggestedPhoto"),
                  },
                }}
              />
            </AdminModal>
          )}
        </div>
        <div className="divide-y divide-border">
          {bots.map((bot) => (
            <article
              key={bot.id}
              className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-black">{bot.name}</p>
                  <StatusBadge
                    active={bot.isActive}
                    activeText={t("statusActiveMasculine")}
                    inactiveText={t("statusInactiveMasculine")}
                  />
                </div>
                <p className="mt-1 text-xs font-semibold text-muted-foreground">
                  {bot.username ? (
                    <a
                      dir="ltr"
                      className="inline-flex text-brand hover:underline"
                      href={`https://t.me/${bot.username}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      @{bot.username}
                    </a>
                  ) : (
                    "—"
                  )}
                </p>
                <p className="mt-1 text-xs font-bold text-muted-foreground">
                  {typeLabel(bot.type)}
                  {bot.course
                    ? ` • ${getCourseDisplayName(bot.course.shortCode, (key) => courseT(key))}`
                    : ""}{" "}
                  • {t("groupsCount", { count: bot._count.groups })}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button asChild color="brand">
                  <Link href={`/admin/settings/telegram/${bot.id}`}>
                    {t("manage")}
                  </Link>
                </Button>
                {canEdit && (
                  <AdminModal
                    title={t("deleteBot")}
                    size="sm"
                    trigger={
                      <Button variant="outline" color="destructive">
                        {t("delete")}
                      </Button>
                    }
                  >
                    <form action={deleteTelegramBot} className="grid gap-4">
                      <input type="hidden" name="botId" value={bot.id} />
                      <p className="text-sm text-muted-foreground">
                        {t("deleteBotWarning")}
                      </p>
                      <HoldToConfirmButton
                        label={t("holdToDelete")}
                        holdingLabel={t("keepHolding")}
                        showIcon={false}
                      />
                    </form>
                  </AdminModal>
                )}
              </div>
            </article>
          ))}
          {bots.length === 0 && (
            <p className="p-10 text-center text-sm font-semibold text-muted-foreground">
              {t("noTelegramBots")}
            </p>
          )}
        </div>
        {botTotalPages > 1 && (
          <div className="border-t border-border p-3">
            <AdminPagination
              page={botPage}
              totalPages={botTotalPages}
              previousLabel={t("previous")}
              nextLabel={t("next")}
              ariaLabel={t("pagination")}
              pageParam="botPage"
            />
          </div>
        )}
      </section>
    </div>
  );
}

function StatusBadge({
  active,
  activeText,
  inactiveText,
}: {
  active: boolean;
  activeText: string;
  inactiveText: string;
}) {
  return (
    <span
      className={`rounded-full px-2.5 py-1 text-xs font-black ${active ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"}`}
    >
      {active ? activeText : inactiveText}
    </span>
  );
}
function ConnectionCard({
  title,
  exists,
  expiresAt,
  updatedAt,
  empty,
  updatedLabel,
  expiresLabel,
  children,
}: {
  title: string;
  exists: boolean;
  expiresAt: Date | null;
  updatedAt: Date | null;
  empty: string;
  updatedLabel: string;
  expiresLabel: string;
  children: ReactNode;
}) {
  return (
    <article className="rounded-xl border border-border bg-muted/15 p-4">
      <h3 className="font-black">{title}</h3>
      {exists ? (
        <dl className="mt-3 grid gap-2 text-sm">
          <div>
            <dt className="text-xs font-bold text-muted-foreground">
              {updatedLabel}
            </dt>
            <dd className="mt-1 font-bold">{updatedAt?.toLocaleString()}</dd>
          </div>
          <div>
            <dt className="text-xs font-bold text-muted-foreground">
              {expiresLabel}
            </dt>
            <dd className="mt-1 font-bold">{expiresAt?.toLocaleString()}</dd>
          </div>
        </dl>
      ) : (
        <p className="mt-3 text-sm font-semibold text-muted-foreground">
          {empty}
        </p>
      )}
      {children ? <div className="mt-4">{children}</div> : null}
    </article>
  );
}
