"use client";

import { useMemo, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { CalendarDays, Clock3, Lock } from "lucide-react";

import { getDateLocale } from "@/i18n/format";
import { saveStudentExamDates } from "@/actions/onboarding";
import type { CourseAccessOption } from "@/lib/courses";
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";
import StableButtonContent from "@/components/ui/StableButtonContent";
import { useToast } from "@/components/ui/Toast";

function dateInsideRange(value: string | null, start: string | null, end: string | null) {
  return Boolean(value && start && end && value >= start && value <= end);
}

function formatDate(value: string | null, locale: string) {
  if (!value) return "";
  const date = new Date(`${value}T12:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(getDateLocale(locale), {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(date);
}

export default function CourseExamDateDialog({
  course,
  displayName,
}: {
  course: CourseAccessOption;
  displayName: string;
}) {
  const t = useTranslations("Onboarding");
  const contentT = useTranslations("MyContent");
  const locale = useLocale();
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [dates, setDates] = useState(() => ({
    periodOne:
      !course.examScheduleIsApproximate &&
      dateInsideRange(course.periodOneExamDate, course.periodOneWindowStart, course.periodOneWindowEnd)
        ? course.periodOneExamDate || ""
        : "",
    periodTwo:
      !course.examScheduleIsApproximate &&
      dateInsideRange(course.periodTwoExamDate, course.periodTwoWindowStart, course.periodTwoWindowEnd)
        ? course.periodTwoExamDate || ""
        : "",
  }));

  const periods = useMemo(
    () => [
      {
        key: "periodOne" as const,
        label: t("periodOne"),
        approx: course.periodOneApproxDate,
        start: course.periodOneWindowStart,
        end: course.periodOneWindowEnd,
      },
      {
        key: "periodTwo" as const,
        label: t("periodTwo"),
        approx: course.periodTwoApproxDate,
        start: course.periodTwoWindowStart,
        end: course.periodTwoWindowEnd,
      },
    ],
    [course, t],
  );

  if (!course.isActivated || !course.activationId) return null;

  const hasEditableDate = periods.some(
    (period) => !course.examScheduleIsApproximate && Boolean(period.start && period.end),
  );

  const save = () => {
    startTransition(async () => {
      const result = await saveStudentExamDates([
        {
          activationId: course.activationId!,
          periodOne: dates.periodOne || null,
          periodTwo: dates.periodTwo || null,
        },
      ]);
      if (!result.success) {
        toast.error(
          contentT("examDatesSaveFailed"),
          result.error === "DATE_OUT_OF_RANGE" ? t("dateOutsideRange") : undefined,
        );
        return;
      }
      toast.success(contentT("examDatesSaved"));
      setOpen(false);
      router.refresh();
    });
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="grid size-10 shrink-0 place-items-center rounded-xl border border-border text-muted-foreground transition-colors hover:border-brand/40 hover:bg-brand/5 hover:text-brand"
        aria-label={contentT("examDates")}
        title={contentT("examDates")}
      >
        <CalendarDays className="size-4.5" />
      </button>

      <Dialog open={open} onOpenChange={(nextOpen) => !isPending && setOpen(nextOpen)}>
        <DialogContent
          className="max-w-2xl"
          overlayClassName="backdrop-blur-sm"
          showClose
          closeLabel={contentT("close")}
        >
          <DialogHeader>
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand/10 text-brand">
                <CalendarDays className="size-5" />
              </span>
              <div className="min-w-0">
                <DialogTitle>{contentT("examDates")}</DialogTitle>
                <p className="mt-1 truncate text-sm text-muted-foreground">{displayName}</p>
              </div>
            </div>
          </DialogHeader>

          <DialogBody className="grid gap-4 sm:grid-cols-2">
            {periods.map((period) => {
              const editable = !course.examScheduleIsApproximate && Boolean(period.start && period.end);
              const value = course.examScheduleIsApproximate ? period.approx || "" : dates[period.key];
              return (
                <label key={period.key} className="grid gap-2 rounded-2xl border border-border/70 bg-background p-4 text-sm font-bold">
                  <span className="flex items-center justify-between gap-2">
                    <span>{period.label}</span>
                    {course.examScheduleIsApproximate && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-1 text-[10px] font-black text-amber-700 dark:text-amber-400">
                        <Clock3 className="size-3" />
                        {t("approximate")}
                      </span>
                    )}
                  </span>

                  <div className="relative">
                    <Input
                      type="date"
                      disabled={!editable}
                      min={editable ? period.start || undefined : undefined}
                      max={editable ? period.end || undefined : undefined}
                      value={value}
                      onChange={(event) =>
                        setDates((current) => ({ ...current, [period.key]: event.target.value }))
                      }
                      className="h-12 pe-10 disabled:bg-muted/50"
                    />
                    {!editable && (
                      <Lock className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    )}
                  </div>

                  <span className="text-xs font-medium leading-5 text-muted-foreground">
                    {course.examScheduleIsApproximate
                      ? period.approx
                        ? t("approximateHint")
                        : t("dateNotSet")
                      : editable
                        ? t("officialRangeHint", {
                            from: formatDate(period.start, locale),
                            to: formatDate(period.end, locale),
                          })
                        : t("officialRangeNotSet")}
                  </span>
                </label>
              );
            })}
          </DialogBody>

          <DialogFooter>
            <button
              type="button"
              onClick={() => setOpen(false)}
              disabled={isPending}
              className="rounded-xl border border-border px-4 py-2.5 text-sm font-bold text-foreground hover:bg-muted disabled:opacity-50"
            >
              {contentT("close")}
            </button>
            {hasEditableDate && (
              <button
                type="button"
                onClick={save}
                disabled={isPending}
                className="inline-flex min-w-28 items-center justify-center rounded-xl bg-brand px-5 py-2.5 text-sm font-black text-white hover:bg-brand-hover disabled:pointer-events-none disabled:opacity-60"
              >
                <StableButtonContent loading={isPending}>{contentT("saveExamDates")}</StableButtonContent>
              </button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
