"use client";

import { useState, type FormEvent, type ReactNode } from "react";

export function PracticeQuestionForm({ action, children, failureMessage }: {
  action: (formData: FormData) => Promise<boolean>;
  children: ReactNode;
  failureMessage: string;
}) {
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    const form = event.currentTarget;
    const missing = ["prompt", "optionA", "optionB", "optionC", "optionD"].some((name) => !String(new FormData(form).get(name) ?? "").trim());
    if (missing) {
      setError(failureMessage);
      form.querySelector<HTMLElement>("[contenteditable=true]")?.focus();
      return;
    }

    setSaving(true);
    setError("");
    try {
      const saved = await action(new FormData(form));
      if (!saved) {
        setError(failureMessage);
        return;
      }
      form.dispatchEvent(new CustomEvent("admin-modal-submit-success", { bubbles: true }));
    } catch {
      setError(failureMessage);
    } finally {
      setSaving(false);
    }
  };

  return <form onSubmit={submit} className="grid gap-5" aria-busy={saving}>
    {children}
    {error && <p role="alert" className="rounded-xl border border-destructive/25 bg-destructive/5 px-4 py-3 text-sm font-bold text-destructive">{error}</p>}
  </form>;
}
