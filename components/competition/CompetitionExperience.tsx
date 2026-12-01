"use client";

import { useLocale, useTranslations } from "next-intl";
import {
  BookOpen,
  CheckCircle2,
  Crown,
  Flame,
  Gauge,
  GraduationCap,
  Library,
  LockKeyhole,
  Medal,
  Sparkles,
  Target,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";

import { getDateLocale, getNumberLocale } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { OfflinePageGuard } from "@/components/offline/OfflinePageGuard";

type Badge = {
  key: string;
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  difficulty: "medium" | "hard" | "elite";
  progress: number;
  target: number;
  unlocked: boolean;
};

type Profile = {
  xp: number;
  level: number;
  levelProgressPercent: number;
  levelProgressXp: number;
  levelRequiredXp: number;
  nextLevelXp: number;
  streakDays: number;
  completedLessons: number;
  completedTests: number;
  correctAnswers: number;
  perfectTests: number;
  uniqueBooks: number;
  activeDays: number;
  badges: Badge[];
  recentEvents: Array<{ sourceType: string; sourceId: string; xp: number; earnedAt: string }>;
};

type Leaderboard = {
  entries: Array<{ rank: number; userId: string; name: string; xp: number; activityCount: number; isSelf: boolean }>;
  self: { rank: number; xp: number; activityCount: number } | null;
};

type Tab = "overview" | "leaderboard" | "badges";

const TAB_ICONS: Record<Tab, LucideIcon> = {
  overview: Gauge,
  leaderboard: Trophy,
  badges: Medal,
};

const SOURCE_ICONS: Record<string, LucideIcon> = {
  training_test: Target,
  lesson_completion: GraduationCap,
  book_access: BookOpen,
  admin_adjustment: Sparkles,
};

const SOURCE_LABELS = {
  training_test: "sources.training_test",
  lesson_completion: "sources.lesson_completion",
  book_access: "sources.book_access",
  admin_adjustment: "sources.admin_adjustment",
} as const;

export function CompetitionExperience({ profile, leaderboard, userId }: { profile: Profile; leaderboard: Leaderboard; userId: string }) {
  const t = useTranslations("Competition");
  const locale = useLocale();
  const [tab, setTab] = useState<Tab>("overview");
  const unlocked = profile.badges.filter((item) => item.unlocked).length;
  const numberFormatter = new Intl.NumberFormat(getNumberLocale(locale));
  const dateFormatter = new Intl.DateTimeFormat(getDateLocale(locale), { day: "numeric", month: "short" });

  return (
    <div className="space-y-5">
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat icon={Sparkles} label={t("xp")} value={numberFormatter.format(profile.xp)} />
        <Stat icon={Gauge} label={t("level")} value={numberFormatter.format(profile.level)} sub={t("levelRemaining", { value: numberFormatter.format(Math.max(0, profile.levelRequiredXp - profile.levelProgressXp)) })} />
        <Stat icon={Flame} label={t("streak")} value={t("days", { count: profile.streakDays })} />
        <Stat icon={Medal} label={t("badgesUnlocked")} value={`${numberFormatter.format(unlocked)}/${numberFormatter.format(profile.badges.length)}`} />
      </section>

      <div className="flex gap-1 overflow-x-auto rounded-2xl border border-border bg-card p-1.5 shadow-sm">
        {(["overview", "leaderboard", "badges"] as Tab[]).map((key) => {
          const Icon = TAB_ICONS[key];
          return (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={cn(
                "inline-flex h-10 min-w-max flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm font-black transition",
                tab === key ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted/50 hover:text-foreground",
              )}
            >
              <Icon className="size-4" />
              {t(`tabs.${key}`)}
            </button>
          );
        })}
      </div>

      {tab === "overview" && (
        <div className="grid gap-5 lg:grid-cols-2">
          <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-black sm:text-lg">{t("levelProgress")}</h2>
                <p className="mt-1 text-xs font-semibold leading-6 text-muted-foreground">{t("levelProgressHint", { level: profile.level + 1 })}</p>
              </div>
              <span className="rounded-lg bg-muted px-2.5 py-1 text-xs font-black text-muted-foreground">{profile.levelProgressPercent}%</span>
            </div>
            <div className="mt-5 h-2.5 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-brand transition-[width] duration-500" style={{ width: `${profile.levelProgressPercent}%` }} />
            </div>
            <div className="mt-3 flex items-center justify-between text-xs font-bold text-muted-foreground">
              <span>{numberFormatter.format(profile.levelProgressXp)} XP</span>
              <span>{numberFormatter.format(profile.levelRequiredXp)} XP</span>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-3">
              <MiniStat icon={GraduationCap} label={t("completedLessons")} value={numberFormatter.format(profile.completedLessons)} />
              <MiniStat icon={Target} label={t("completedTests")} value={numberFormatter.format(profile.completedTests)} />
              <MiniStat icon={CheckCircle2} label={t("correctAnswers")} value={numberFormatter.format(profile.correctAnswers)} />
              <MiniStat icon={Library} label={t("booksUsed")} value={numberFormatter.format(profile.uniqueBooks)} />
            </div>
          </section>

          <section className="rounded-2xl border border-border bg-card shadow-sm">
            <div className="border-b border-border p-5">
              <h2 className="text-base font-black sm:text-lg">{t("recentXp")}</h2>
              <p className="mt-1 text-xs font-semibold text-muted-foreground">{t("recentXpHint")}</p>
            </div>
            {profile.recentEvents.length ? (
              <div className="divide-y divide-border">
                {profile.recentEvents.slice(0, 6).map((event) => {
                  const Icon = SOURCE_ICONS[event.sourceType] ?? Sparkles;
                  return (
                    <div key={`${event.sourceType}-${event.sourceId}`} className="flex items-center gap-3 p-4">
                      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground"><Icon className="size-4" /></span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-black">{t(SOURCE_LABELS[event.sourceType as keyof typeof SOURCE_LABELS] ?? "sources.other")}</p>
                        <p className="mt-0.5 text-[11px] font-semibold text-muted-foreground">{dateFormatter.format(new Date(event.earnedAt))}</p>
                      </div>
                      <span className="text-sm font-black text-brand">+{numberFormatter.format(event.xp)} XP</span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <Empty icon={Sparkles} title={t("noXpYet")} body={t("noXpYetBody")} />
            )}
          </section>
        </div>
      )}

      {tab === "leaderboard" && (
        <OfflinePageGuard policy="leaderboard" userId={userId}>
        <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-5">
            <div>
              <h2 className="text-base font-black sm:text-lg">{t("leaderboard")}</h2>
              <p className="mt-1 text-xs font-semibold text-muted-foreground">{t("leaderboardHint")}</p>
            </div>
            {leaderboard.self && <span className="rounded-lg bg-muted px-3 py-1.5 text-xs font-black">{t("yourRank", { rank: leaderboard.self.rank })}</span>}
          </div>
          {leaderboard.entries.length ? (
            <div className="divide-y divide-border">
              {leaderboard.entries.map((entry) => (
                <div key={entry.userId} className={cn("flex items-center gap-3 px-4 py-3.5 sm:px-5", entry.isSelf && "bg-brand/5")}>
                  <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg text-sm font-black", entry.rank === 1 ? "bg-amber-500/15 text-amber-700 dark:text-amber-300" : "bg-muted text-muted-foreground")}>
                    {entry.rank === 1 ? <Crown className="size-4" /> : numberFormatter.format(entry.rank)}
                  </span>
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-xs font-black text-muted-foreground">{entry.name.trim().charAt(0) || "غ"}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-black">{entry.name}{entry.isSelf ? ` · ${t("you")}` : ""}</p>
                    <p className="mt-0.5 text-[11px] font-semibold text-muted-foreground">{t("activityCount", { count: entry.activityCount })}</p>
                  </div>
                  <span className="shrink-0 text-sm font-black tabular-nums">{numberFormatter.format(entry.xp)} XP</span>
                </div>
              ))}
              {leaderboard.self && !leaderboard.entries.some((entry) => entry.isSelf) && (
                <div className="flex items-center gap-3 border-t-2 border-border bg-brand/5 px-4 py-3.5 sm:px-5">
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-sm font-black text-muted-foreground">{numberFormatter.format(leaderboard.self.rank)}</span>
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-xs font-black text-muted-foreground">{locale === "ar" ? "أ" : "Y"}</span>
                  <div className="min-w-0 flex-1"><p className="text-sm font-black">{t("you")}</p><p className="mt-0.5 text-[11px] font-semibold text-muted-foreground">{t("activityCount", { count: leaderboard.self.activityCount })}</p></div>
                  <span className="shrink-0 text-sm font-black tabular-nums">{numberFormatter.format(leaderboard.self.xp)} XP</span>
                </div>
              )}
            </div>
          ) : (
            <Empty icon={Trophy} title={t("emptyLeaderboard")} body={t("emptyLeaderboardBody")} />
          )}
        </section>
        </OfflinePageGuard>
      )}

      {tab === "badges" && (
        <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-base font-black sm:text-lg">{t("badges")}</h2>
              <p className="mt-1 text-xs font-semibold leading-6 text-muted-foreground">{t("badgesHint")}</p>
            </div>
            <span className="text-xs font-black text-muted-foreground">{t("badgeCount", { unlocked, total: profile.badges.length })}</span>
          </div>
          <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {profile.badges.map((item) => {
              const value = Math.min(item.progress, item.target);
              const percent = Math.max(0, Math.min(100, Math.round((value / item.target) * 100)));
              return (
                <article key={item.key} className={cn("rounded-2xl border p-4", item.unlocked ? "border-border bg-background" : "border-border bg-muted/15")}>
                  <div className="flex items-start gap-3">
                    <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", item.unlocked ? "bg-brand/10 text-brand" : "bg-muted text-muted-foreground")}>
                      {item.unlocked ? <Medal className="size-5" /> : <LockKeyhole className="size-4" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-black">{locale === "ar" ? item.titleAr : item.titleEn}</h3>
                        <span className={cn("rounded-md px-1.5 py-0.5 text-[9px] font-black", item.difficulty === "elite" ? "bg-violet-500/10 text-violet-700 dark:text-violet-300" : item.difficulty === "hard" ? "bg-amber-500/10 text-amber-700 dark:text-amber-300" : "bg-muted text-muted-foreground")}>{t(`difficulty.${item.difficulty}`)}</span>
                      </div>
                      <p className="mt-1 text-[11px] font-semibold leading-5 text-muted-foreground">{locale === "ar" ? item.descriptionAr : item.descriptionEn}</p>
                    </div>
                  </div>
                  <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-brand" style={{ width: `${percent}%` }} /></div>
                  <div className="mt-2 flex items-center justify-between text-[10px] font-bold text-muted-foreground">
                    <span>{item.unlocked ? t("unlocked") : t("inProgress")}</span>
                    <span>{numberFormatter.format(value)} / {numberFormatter.format(item.target)}</span>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

function Stat({ icon: Icon, label, value, sub }: { icon: LucideIcon; label: string; value: string; sub?: string }) {
  return <div className="rounded-2xl border border-border bg-card p-4 shadow-sm"><Icon className="size-5 text-muted-foreground" /><p className="mt-3 text-xs font-bold text-muted-foreground">{label}</p><p className="mt-1 text-xl font-black">{value}</p>{sub && <p className="mt-1 text-[10px] font-semibold text-muted-foreground">{sub}</p>}</div>;
}

function MiniStat({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return <div className="rounded-xl border border-border bg-background p-3"><Icon className="size-4 text-muted-foreground" /><p className="mt-2 text-[10px] font-bold text-muted-foreground">{label}</p><p className="mt-0.5 text-base font-black">{value}</p></div>;
}

function Empty({ icon: Icon, title, body }: { icon: LucideIcon; title: string; body: string }) {
  return <div className="grid min-h-52 place-items-center p-6 text-center"><div><span className="mx-auto grid size-11 place-items-center rounded-xl bg-muted text-muted-foreground"><Icon className="size-5" /></span><p className="mt-3 text-sm font-black">{title}</p><p className="mx-auto mt-1 max-w-sm text-xs font-semibold leading-6 text-muted-foreground">{body}</p></div></div>;
}
