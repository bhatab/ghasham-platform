"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { changeRequiredPassword } from "@/features/auth/actions/profile-actions";
import { Button } from "@/components/ui/Button";

type Copy = {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
  submit: string;
  errors: Record<string, string>;
};

export function RequiredPasswordChangeForm({ copy }: { copy: Copy }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        setError(null);
        startTransition(async () => {
          const result = await changeRequiredPassword(data);
          if (!result.ok) {
            setError(copy.errors[result.error ?? "FAILED"] ?? copy.errors.FAILED);
            return;
          }
          router.replace(result.nextPath ?? "/");
          router.refresh();
        });
      }}
    >
      <label className="grid gap-2 text-sm font-bold text-foreground">
        <span>{copy.currentPassword}</span>
        <input className="h-12 rounded-xl border border-border bg-background px-4 outline-none transition focus:border-brand focus:ring-3 focus:ring-brand/15" type="password" name="currentPassword" autoComplete="current-password" required />
      </label>
      <label className="grid gap-2 text-sm font-bold text-foreground">
        <span>{copy.newPassword}</span>
        <input className="h-12 rounded-xl border border-border bg-background px-4 outline-none transition focus:border-brand focus:ring-3 focus:ring-brand/15" type="password" name="newPassword" autoComplete="new-password" required minLength={8} />
      </label>
      <label className="grid gap-2 text-sm font-bold text-foreground">
        <span>{copy.confirmPassword}</span>
        <input className="h-12 rounded-xl border border-border bg-background px-4 outline-none transition focus:border-brand focus:ring-3 focus:ring-brand/15" type="password" name="confirmPassword" autoComplete="new-password" required minLength={8} />
      </label>
      {error && <p role="alert" className="rounded-xl border border-destructive/20 bg-destructive/5 px-3 py-2.5 text-sm font-bold text-destructive">{error}</p>}
      <Button type="submit" color="brand" className="mt-1 h-12 w-full" disabled={pending}>{copy.submit}</Button>
    </form>
  );
}
