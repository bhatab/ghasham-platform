"use client";

import { useState, useTransition, type ReactNode } from "react";
import { Check, Copy } from "lucide-react";

import { createAdminAccount, type CreateAdminAccountResult } from "@/actions/admin/admins/write";
import { Button } from "@/components/ui/button";

type CopyText = {
  submit: string;
  credentialsTitle: string;
  credentialsHelp: string;
  phone: string;
  password: string;
  platformLink: string;
  copyAll: string;
  copied: string;
  errors: Record<string, string>;
};

export function CreateAdminAccountForm({ children, platformUrl, copy }: { children: ReactNode; platformUrl: string; copy: CopyText }) {
  const [result, setResult] = useState<CreateAdminAccountResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [pending, startTransition] = useTransition();

  if (result?.ok && result.credentials) {
    const bundle = `${copy.phone}: ${result.credentials.phone}\n${copy.password}: ${result.credentials.password}\n${copy.platformLink}: ${platformUrl}`;
    return (
      <div className="grid gap-4">
        <div className="rounded-2xl border border-success/25 bg-success/5 p-5">
          <h3 className="font-black text-foreground">{copy.credentialsTitle}</h3>
          <p className="mt-1 text-sm font-semibold text-muted-foreground">{copy.credentialsHelp}</p>
          <dl className="mt-5 grid gap-3">
            <Credential label={copy.phone} value={result.credentials.phone} />
            <Credential label={copy.password} value={result.credentials.password} />
            <Credential label={copy.platformLink} value={platformUrl} />
          </dl>
        </div>
        <Button type="button" color="brand" className="w-full" onClick={() => void navigator.clipboard.writeText(bundle).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 1800); })}>
          {copied ? <Check className="size-4" /> : <Copy className="size-4" />}{copied ? copy.copied : copy.copyAll}
        </Button>
      </div>
    );
  }

  return (
    <form
      className="grid gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        setResult(null);
        startTransition(async () => setResult(await createAdminAccount(data)));
      }}
    >
      {children}
      {result?.error && <p role="alert" className="rounded-xl border border-destructive/20 bg-destructive/5 px-3 py-2.5 text-sm font-bold text-destructive">{copy.errors[result.error] ?? copy.errors.FAILED}</p>}
      <Button type="submit" color="brand" disabled={pending}>{copy.submit}</Button>
    </form>
  );
}

function Credential({ label, value }: { label: string; value: string }) {
  return <div className="rounded-xl border border-border bg-background px-4 py-3"><dt className="text-xs font-black text-muted-foreground">{label}</dt><dd dir="ltr" className="mt-1 break-all text-sm font-black text-foreground">{value}</dd></div>;
}
