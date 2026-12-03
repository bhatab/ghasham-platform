import Link from "next/link";
import { Plus } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { deleteTelegramBot } from "@/actions/admin/telegram";
import { AdminModal } from "@/components/admin/AdminModal";
import { AdminPagination } from "@/components/admin/AdminPagination";
import { HoldToConfirmButton } from "@/components/admin/HoldToConfirmButton";
import { PageHeader } from "@/components/admin/PageHeader";
import { TelegramBotCreateForm } from "@/components/admin/settings/TelegramBotCreateForm";
import { Button } from "@/components/ui/button";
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
    balance,
    bots,
    botCount,
    courses,
  ] = await Promise.all([
    getTranslations("Admin"),
    getTranslations("MyContent"),
    checkAuthenticaBalanceAndAlert(),
    prisma.telegramBot.findMany({
      where: { type: { in: ["contact", "supervisor"] } },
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
    prisma.telegramBot.count({ where: { type: { in: ["contact", "supervisor"] } } }),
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
    type === "contact"
        ? t("telegramContactBot")
        : t("telegramSupervisorBot");

  return (
    <div className="space-y-6">
      <PageHeader title={t("settingsTitle")} />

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
                  supervisor: t("telegramNotificationsBot"),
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
