"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { PhoneField, toInternationalPhone, type PhoneCountry } from "@/components/auth/PhoneField";
import {
  completeRegistration,
  initiateRegistration,
  resendOtpForRegistration,
  verifyOtpForRegistration,
} from "@/actions/auth";

export default function SignupForm() {
  const t = useTranslations("Signup");
  const router = useRouter();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [phoneCountry, setPhoneCountry] = useState<PhoneCountry>("SA");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const submittedPhone = toInternationalPhone(phoneCountry, phone);

  const run = (action: () => Promise<{ success?: boolean; error?: string }>, onSuccess: () => void) => {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const result = await action();
      if (!result.success) {
        setError(result.error || t("unknownError"));
        return;
      }
      onSuccess();
    });
  };

  return (
    <div>
      <div className="mb-6 flex gap-2" aria-label={t("progressLabel")}>
        {[1, 2, 3].map((item) => (
          <span key={item} className={`h-1.5 flex-1 rounded-full ${item <= step ? "bg-brand" : "bg-muted"}`} />
        ))}
      </div>

      {error && <p role="alert" className="mb-4 rounded-xl bg-destructive/10 px-4 py-3 text-sm font-bold text-destructive">{error}</p>}
      {notice && <p role="status" className="mb-4 rounded-xl bg-brand/10 px-4 py-3 text-sm font-bold text-brand">{notice}</p>}

      {step === 1 && (
        <form onSubmit={(event) => { event.preventDefault(); run(() => initiateRegistration(submittedPhone), () => setStep(2)); }} className="grid gap-4">
          <PhoneField
            id="signup-phone"
            label={t("phoneLabel")}
            countryLabel={t("countryCode")}
            placeholder={t("phonePlaceholder")}
            country={phoneCountry}
            value={phone}
            onCountryChange={setPhoneCountry}
            onChange={setPhone}
            disabled={isPending}
          />
          <button type="submit" disabled={isPending} className="h-12 rounded-xl bg-brand px-5 text-sm font-bold text-white hover:bg-brand-hover disabled:opacity-60">{isPending ? t("working") : t("sendCode")}</button>
          <p className="text-center text-[11px] leading-5 text-muted-foreground">
            {t("legalNotice")} {" "}
            <Link href="/terms" className="font-bold text-brand hover:underline">{t("termsLink")}</Link>
            {" "}{t("and")}{" "}
            <Link href="/privacy" className="font-bold text-brand hover:underline">{t("privacyLink")}</Link>.
          </p>
        </form>
      )}

      {step === 2 && (
        <form onSubmit={(event) => { event.preventDefault(); run(() => verifyOtpForRegistration(submittedPhone, otp), () => setStep(3)); }} className="grid gap-4">
          <p className="text-sm leading-6 text-muted-foreground">{t("otpDescription")}</p>
          <label className="grid gap-2 text-sm font-bold">
            <span>{t("otpLabel")}</span>
            <input type="text" inputMode="numeric" autoComplete="one-time-code" value={otp} onChange={(e) => setOtp(e.target.value)} placeholder={t("otpPlaceholder")} required disabled={isPending} className="h-12 rounded-xl border border-border bg-background px-4 text-center tracking-[0.35em] outline-none transition focus:border-brand focus:ring-3 focus:ring-brand/15 disabled:opacity-60" />
          </label>
          <button type="submit" disabled={isPending} className="h-12 rounded-xl bg-brand px-5 text-sm font-bold text-white hover:bg-brand-hover disabled:opacity-60">{isPending ? t("working") : t("verifyCode")}</button>
          <button type="button" disabled={isPending} onClick={() => run(() => resendOtpForRegistration(submittedPhone), () => setNotice(t("codeResent")))} className="text-sm font-bold text-brand hover:underline disabled:opacity-60">{t("resendCode")}</button>
        </form>
      )}

      {step === 3 && (
        <form onSubmit={(event) => { event.preventDefault(); run(() => completeRegistration({ phone: submittedPhone, password }), () => { router.replace("/"); router.refresh(); }); }} className="grid gap-4">
          <label className="grid gap-2 text-sm font-bold">
            <span>{t("passwordLabel")}</span>
            <input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={t("passwordPlaceholder")} required disabled={isPending} className="h-12 rounded-xl border border-border bg-background px-4 outline-none transition focus:border-brand focus:ring-3 focus:ring-brand/15 disabled:opacity-60" />
          </label>
          <p className="text-xs leading-5 text-muted-foreground">{t("passwordHint")}</p>
          <button type="submit" disabled={isPending} className="h-12 rounded-xl bg-brand px-5 text-sm font-bold text-white hover:bg-brand-hover disabled:opacity-60">{isPending ? t("working") : t("completeRegistration")}</button>
        </form>
      )}

      <p className="mt-5 text-center text-xs text-muted-foreground">
        {t("hasAccount")} <Link href="/login" className="font-bold text-brand hover:underline">{t("login")}</Link>
      </p>
    </div>
  );
}
