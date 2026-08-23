"use client";

import { useMemo, useState } from "react";

const MAX_SELECTABLE_DAYS = 10;
const DAY_MS = 86_400_000;

function addDays(value: string, days: number) {
  if (!value) return undefined;
  const date = new Date(`${value}T12:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return undefined;
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

type Labels = {
  title: string;
  approximateToggle: string;
  approximateToggleHint: string;
  officialHint: string;
  approximateHint: string;
  periodOne: string;
  periodTwo: string;
  from: string;
  to: string;
  approximateDate: string;
  maxRange: string;
};

type Props = {
  approximate: boolean;
  periodOneApproxDate: string;
  periodTwoApproxDate: string;
  periodOneStart: string;
  periodOneEnd: string;
  periodTwoStart: string;
  periodTwoEnd: string;
  labels: Labels;
};

export default function AdminExamScheduleFields({
  approximate: initialApproximate,
  periodOneApproxDate: initialPeriodOneApproxDate,
  periodTwoApproxDate: initialPeriodTwoApproxDate,
  periodOneStart: initialPeriodOneStart,
  periodOneEnd: initialPeriodOneEnd,
  periodTwoStart: initialPeriodTwoStart,
  periodTwoEnd: initialPeriodTwoEnd,
  labels,
}: Props) {
  const [approximate, setApproximate] = useState(initialApproximate);
  const [periodOneApproxDate, setPeriodOneApproxDate] = useState(initialPeriodOneApproxDate);
  const [periodTwoApproxDate, setPeriodTwoApproxDate] = useState(initialPeriodTwoApproxDate);
  const [periodOneStart, setPeriodOneStart] = useState(initialPeriodOneStart);
  const [periodOneEnd, setPeriodOneEnd] = useState(initialPeriodOneEnd);
  const [periodTwoStart, setPeriodTwoStart] = useState(initialPeriodTwoStart);
  const [periodTwoEnd, setPeriodTwoEnd] = useState(initialPeriodTwoEnd);

  const periodOneMax = useMemo(() => addDays(periodOneStart, MAX_SELECTABLE_DAYS - 1), [periodOneStart]);
  const periodTwoMax = useMemo(() => addDays(periodTwoStart, MAX_SELECTABLE_DAYS - 1), [periodTwoStart]);

  function updateStart(period: 1 | 2, value: string) {
    const max = addDays(value, MAX_SELECTABLE_DAYS - 1);
    if (period === 1) {
      setPeriodOneStart(value);
      if (periodOneEnd && (periodOneEnd < value || (max && periodOneEnd > max))) setPeriodOneEnd("");
      return;
    }
    setPeriodTwoStart(value);
    if (periodTwoEnd && (periodTwoEnd < value || (max && periodTwoEnd > max))) setPeriodTwoEnd("");
  }

  const periodCard = (
    period: 1 | 2,
    title: string,
    start: string,
    end: string,
    max: string | undefined,
    approxDate: string,
  ) => (
    <div className="grid gap-4 rounded-2xl border border-border/70 bg-background p-4">
      <div>
        <h3 className="text-sm font-black text-foreground">{title}</h3>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">
          {approximate ? labels.approximateHint : labels.maxRange}
        </p>
      </div>

      {approximate ? (
        <label className="grid gap-2 text-sm font-bold">
          <span>{labels.approximateDate}</span>
          <input
            name={period === 1 ? "periodOneApproxExamDate" : "periodTwoApproxExamDate"}
            type="date"
            value={approxDate}
            onChange={(event) => period === 1 ? setPeriodOneApproxDate(event.target.value) : setPeriodTwoApproxDate(event.target.value)}
          />
        </label>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-2 text-sm font-bold">
            <span>{labels.from}</span>
            <input
              name={period === 1 ? "periodOneExamWindowStart" : "periodTwoExamWindowStart"}
              type="date"
              required
              value={start}
              onChange={(event) => updateStart(period, event.target.value)}
            />
          </label>
          <label className="grid gap-2 text-sm font-bold">
            <span>{labels.to}</span>
            <input
              name={period === 1 ? "periodOneExamWindowEnd" : "periodTwoExamWindowEnd"}
              type="date"
              required
              min={start || undefined}
              max={max}
              value={end}
              onChange={(event) => period === 1 ? setPeriodOneEnd(event.target.value) : setPeriodTwoEnd(event.target.value)}
            />
          </label>
        </div>
      )}

      {approximate ? (
        <>
          <input type="hidden" name={period === 1 ? "periodOneExamWindowStart" : "periodTwoExamWindowStart"} value={start} />
          <input type="hidden" name={period === 1 ? "periodOneExamWindowEnd" : "periodTwoExamWindowEnd"} value={end} />
        </>
      ) : (
        <input type="hidden" name={period === 1 ? "periodOneApproxExamDate" : "periodTwoApproxExamDate"} value={approxDate} />
      )}
    </div>
  );

  return (
    <div className="grid gap-4 rounded-2xl border border-border/70 bg-muted/20 p-4 sm:col-span-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-sm font-black text-foreground">{labels.title}</h2>
          <p className="mt-1 max-w-2xl text-xs leading-5 text-muted-foreground">
            {approximate ? labels.approximateToggleHint : labels.officialHint}
          </p>
        </div>

        <label className="admin-choice-card shrink-0 sm:max-w-xs">
          <input
            name="examScheduleIsApproximate"
            type="checkbox"
            value="true"
            checked={approximate}
            onChange={(event) => setApproximate(event.target.checked)}
          />
          <span>{labels.approximateToggle}</span>
        </label>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {periodCard(1, labels.periodOne, periodOneStart, periodOneEnd, periodOneMax, periodOneApproxDate)}
        {periodCard(2, labels.periodTwo, periodTwoStart, periodTwoEnd, periodTwoMax, periodTwoApproxDate)}
      </div>
    </div>
  );
}
