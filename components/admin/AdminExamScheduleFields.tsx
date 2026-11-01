"use client";

import { useState } from "react";
import { AdminDateField } from "@/components/admin/AdminDateField";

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
  locale?: string;
};

export default function AdminExamScheduleFields({ approximate: initialApproximate, periodOneApproxDate, periodTwoApproxDate, periodOneStart, periodOneEnd, periodTwoStart, periodTwoEnd, labels, locale = "ar" }: Props) {
  const [approximate, setApproximate] = useState(initialApproximate);
  return <div className="grid gap-4 rounded-2xl border border-border/70 bg-muted/20 p-4 sm:col-span-3">
    <div className="flex items-center justify-between gap-4"><h2 className="text-sm font-black text-foreground">{labels.title}</h2><div className="flex items-center gap-2"><span className="text-xs font-black text-muted-foreground">{labels.approximateToggle}</span><input type="hidden" name="examScheduleIsApproximate" value={approximate ? "true" : "false"} /><button type="button" role="switch" aria-checked={approximate} onClick={() => setApproximate((value) => !value)} className={`flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 ${approximate ? "justify-end bg-brand" : "justify-start bg-muted"}`}><span className="grid size-5 place-items-center rounded-full bg-white shadow-sm"><span className={`size-2 rounded-full ${approximate ? "bg-brand" : "bg-border"}`} /></span></button></div></div>
    <div className="grid gap-4 lg:grid-cols-2">
      <PeriodCard title={labels.periodOne} approximate={approximate} locale={locale} startName="periodOneExamWindowStart" endName="periodOneExamWindowEnd" approxName="periodOneApproxExamDate" start={periodOneStart} end={periodOneEnd} approx={periodOneApproxDate} labels={labels} />
      <PeriodCard title={labels.periodTwo} approximate={approximate} locale={locale} startName="periodTwoExamWindowStart" endName="periodTwoExamWindowEnd" approxName="periodTwoApproxExamDate" start={periodTwoStart} end={periodTwoEnd} approx={periodTwoApproxDate} labels={labels} />
    </div>
  </div>;
}

function PeriodCard({ title, approximate, locale, startName, endName, approxName, start, end, approx, labels }: { title: string; approximate: boolean; locale: string; startName: string; endName: string; approxName: string; start: string; end: string; approx: string; labels: Labels }) {
  return <div className="grid gap-4 rounded-2xl border border-border/70 bg-background p-4"><h3 className="text-sm font-black text-foreground">{title}</h3>{approximate ? <AdminDateField name={approxName} label={labels.approximateDate} defaultValue={approx} locale={locale} /> : <div className="grid gap-3 sm:grid-cols-2"><AdminDateField name={startName} label={labels.from} defaultValue={start} locale={locale} required /><AdminDateField name={endName} label={labels.to} defaultValue={end} locale={locale} required /></div>}{approximate ? <><input type="hidden" name={startName} value={start} /><input type="hidden" name={endName} value={end} /></> : <input type="hidden" name={approxName} value={approx} />}</div>;
}
