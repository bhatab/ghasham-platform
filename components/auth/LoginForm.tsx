"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { login } from "@/actions/auth";
import { PhoneField, type PhoneCountry } from "@/components/auth/PhoneField";
import { useToast } from "@/components/ui/Toast";
import StableButtonContent from "@/components/ui/StableButtonContent";

export function LoginForm() {
  const t = useTranslations("Login");
  const router = useRouter();
  const toast = useToast();
  const [phoneCountry, setPhoneCountry] = useState<PhoneCountry>("SA");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isPending, startTransition] = useTransition();

  const handleSubmit = (formData: FormData) => {
    startTransition(async () => {
      const result = await login(formData);
      if (result?.error) {
        toast.error(t("loginFailed"), result.error);
        return;
      }
      if (result?.success) {
        if (result.accountRestored) toast.success(t("accountRestored"));
        router.replace(result.passwordChangeRequired ? "/change-password" : result.onboardingRequired ? "/onboarding" : "/");
        router.refresh();
      }
    });
  };

  return (
    <form action={handleSubmit} className="grid gap-4">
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
        <span className="relative block">
          <input type={showPassword ? "text" : "password"} name="password" autoComplete="current-password" placeholder={t("passwordPlaceholder")} value={password} onChange={(event) => setPassword(event.target.value)} required disabled={isPending} className="h-12 w-full rounded-xl border border-border bg-background px-4 pe-12 outline-none transition focus:border-brand focus:ring-3 focus:ring-brand/15 disabled:opacity-60" />
          <button type="button" onClick={() => setShowPassword((visible) => !visible)} disabled={isPending} aria-label={t(showPassword ? "hidePassword" : "showPassword")} aria-pressed={showPassword} className="absolute inset-y-0 end-2 grid w-10 place-items-center rounded-lg text-muted-foreground transition hover:bg-muted hover:text-foreground disabled:opacity-50">
            {showPassword ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
          </button>
        </span>
      </label>

      <button type="submit" disabled={isPending} className="mt-1 h-12 rounded-xl bg-brand px-5 text-sm font-bold text-white transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60">
        <StableButtonContent loading={isPending}>{t("submit")}</StableButtonContent>
      </button>

      <p className="text-center text-xs text-muted-foreground">
        {t("noAccount")} <Link href="/activate" className="font-bold text-brand hover:underline">{t("createAccount")}</Link>
      </p>
    </form>
  );
}
