"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { login } from "@/actions/auth";
import { PhoneField, type PhoneCountry } from "@/components/auth/PhoneField";

export function LoginForm() {
  const t = useTranslations("Login");
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [phoneCountry, setPhoneCountry] = useState<PhoneCountry>("SA");
  const [phone, setPhone] = useState("");
  const [isPending, startTransition] = useTransition();

  const handleSubmit = (formData: FormData) => {
    setError(null);
    startTransition(async () => {
      const result = await login(formData);
      if (result?.error) {
        setError(result.error);
        return;
      }
      if (result?.success) {
        router.replace("/");
        router.refresh();
      }
    });
  };

  return (
    <form action={handleSubmit} className="grid gap-4">
      {error && <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-sm font-bold text-destructive">{error}</p>}

      <PhoneField
        id="login-phone"
        name="phone"
        label={t("phoneLabel")}
        countryLabel={t("countryCode")}
        placeholder={t("phonePlaceholder")}
        country={phoneCountry}
        value={phone}
        onCountryChange={setPhoneCountry}
        onChange={setPhone}
        disabled={isPending}
      />

      <label className="grid gap-2 text-sm font-bold text-foreground">
        <span>{t("passwordLabel")}</span>
        <input type="password" name="password" autoComplete="current-password" placeholder={t("passwordPlaceholder")} required disabled={isPending} className="h-12 rounded-xl border border-border bg-background px-4 outline-none transition focus:border-brand focus:ring-3 focus:ring-brand/15 disabled:opacity-60" />
      </label>

      <button type="submit" disabled={isPending} className="mt-1 h-12 rounded-xl bg-brand px-5 text-sm font-bold text-white transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60">
        {isPending ? t("submitting") : t("submit")}
      </button>

      <p className="text-center text-xs text-muted-foreground">
        {t("noAccount")} <Link href="/signup" className="font-bold text-brand hover:underline">{t("createAccount")}</Link>
      </p>
    </form>
  );
}
