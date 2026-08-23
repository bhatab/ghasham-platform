"use client";

import { CheckCircle2, XCircle } from "lucide-react";
import type { ReactNode } from "react";

export type PasswordRequirementLabels = {
  length: string;
  uppercase: string;
  lowercase: string;
  number: string;
  valid: string;
  invalid: string;
  match: string;
  mismatch: string;
};

export const passwordRuleState = (value: string) => [
  value.length >= 8,
  /[A-Z]/.test(value),
  /[a-z]/.test(value),
  /\d/.test(value),
] as const;

function StatusLine({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <div className={`flex items-center gap-2 text-xs font-semibold ${ok ? "text-emerald-600" : "text-destructive"}`}>
      {ok ? <CheckCircle2 className="size-4 shrink-0" /> : <XCircle className="size-4 shrink-0" />}
      <span>{children}</span>
    </div>
  );
}

export function PasswordRequirements({
  value,
  focused,
  labels,
}: {
  value: string;
  focused: boolean;
  labels: PasswordRequirementLabels;
}) {
  if (!value) return null;
  const rules = passwordRuleState(value);
  const valid = rules.every(Boolean);

  if (!focused) return <StatusLine ok={valid}>{valid ? labels.valid : labels.invalid}</StatusLine>;

  return (
    <div className="grid gap-1.5 pt-1">
      <StatusLine ok={rules[0]}>{labels.length}</StatusLine>
      <StatusLine ok={rules[1]}>{labels.uppercase}</StatusLine>
      <StatusLine ok={rules[2]}>{labels.lowercase}</StatusLine>
      <StatusLine ok={rules[3]}>{labels.number}</StatusLine>
    </div>
  );
}

export function PasswordMatchStatus({
  password,
  confirmation,
  focused,
  labels,
}: {
  password: string;
  confirmation: string;
  focused: boolean;
  labels: Pick<PasswordRequirementLabels, "match" | "mismatch">;
}) {
  if (!confirmation) return null;
  const matches = password === confirmation;
  return <StatusLine ok={matches}>{matches ? labels.match : labels.mismatch}</StatusLine>;
}
