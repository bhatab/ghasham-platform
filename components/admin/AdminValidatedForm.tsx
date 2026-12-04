"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";

export function AdminValidatedForm({ action, children, className, failureMessage, successMessage, savingMessage, resetOnSuccess = false }: {
  action: (formData: FormData) => Promise<boolean>;
  children: ReactNode;
  className?: string;
  failureMessage: string;
  successMessage: string;
  savingMessage: string;
  resetOnSuccess?: boolean;
}) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<"success" | "error" | null>(null);
  const [resetKey, setResetKey] = useState(0);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    if (submitter?.hasAttribute("formaction")) return;
    event.preventDefault();
    if (saving || !event.currentTarget.reportValidity()) return;
    const form = event.currentTarget;
    setSaving(true);
    setStatus(null);
    try {
      const saved = await action(new FormData(form));
      setStatus(saved ? "success" : "error");
      if (saved) {
        if (resetOnSuccess) { form.reset(); setResetKey((value) => value + 1); }
        router.refresh();
      }
    } catch {
      setStatus("error");
    } finally {
      setSaving(false);
    }
  };

  return <form key={resetKey} onSubmit={submit} onInvalidCapture={() => setStatus("error")} className={className} aria-busy={saving}>
    {children}
    {saving && <p role="status" className="col-span-full text-sm font-bold text-muted-foreground">{savingMessage}</p>}
    {status && <p role={status === "error" ? "alert" : "status"} className={`col-span-full rounded-xl border px-4 py-3 text-sm font-bold ${status === "success" ? "border-success/25 bg-success/5 text-success" : "border-destructive/25 bg-destructive/5 text-destructive"}`}>{status === "success" ? successMessage : failureMessage}</p>}
  </form>;
}
