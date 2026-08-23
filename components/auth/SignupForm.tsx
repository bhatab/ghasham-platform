"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ArrowLeft, ArrowRight, Check, MessageCircle, RotateCcw, ShieldCheck } from "lucide-react";

import { PhoneField, toInternationalPhone, type PhoneCountry } from "@/components/auth/PhoneField";
import { BrandLoader, BrandMark } from "@/components/ui/BrandMark";
import {
  PasswordMatchStatus,
  PasswordRequirements,
  passwordRuleState,
} from "@/components/auth/PasswordRequirements";
import { useToast } from "@/components/ui/Toast";
import {
  completeRegistration,
  initiateRegistration,
  resendOtpForRegistration,
  verifyOtpForRegistration,
} from "@/actions/auth";

const RESEND_WINDOW_SECONDS = 120;

type ActionResult = {
  success?: boolean;
  error?: string;
  retryAfter?: number;
};

function formatTimer(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}

function SubmitButton({ pending, children }: { pending: boolean; children: React.ReactNode }) {
  return (
    <button
      type="submit"
      disabled={pending}
      className="activation-primary-button group relative mt-1 inline-flex h-12 items-center justify-center overflow-hidden rounded-2xl bg-brand px-5 text-sm font-black text-white shadow-lg shadow-brand/20 transition-all hover:-translate-y-0.5 hover:bg-brand-hover hover:shadow-xl hover:shadow-brand/20 disabled:pointer-events-none"
    >
      <span className={`transition-all duration-200 ${pending ? "scale-90 opacity-0" : "scale-100 opacity-100"}`}>{children}</span>
      {pending && (
        <span className="absolute inset-0 grid place-items-center text-white" role="status" aria-label="Loading">
          <BrandLoader className="h-6 w-auto" />
        </span>
      )}
    </button>
  );
}

export default function SignupForm({ whatsappUrl }: { whatsappUrl?: string }) {
  const t = useTranslations("Signup");
  const locale = useLocale();
  const router = useRouter();
  const toast = useToast();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [phoneCountry, setPhoneCountry] = useState<PhoneCountry>("SA");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordFocused, setPasswordFocused] = useState(false);
  const [confirmFocused, setConfirmFocused] = useState(false);
  const [resendAvailableAt, setResendAvailableAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [isPending, startTransition] = useTransition();

  const submittedPhone = toInternationalPhone(phoneCountry, phone);
  const passwordRules = passwordRuleState(password);
  const passwordValid = passwordRules.every(Boolean);
  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword;
  const resendSeconds = Math.max(0, Math.ceil((resendAvailableAt - now) / 1000));
  const BackIcon = locale === "ar" ? ArrowRight : ArrowLeft;

  const passwordLabels = useMemo(() => ({
    length: t("passwordRuleLength"),
    uppercase: t("passwordRuleUppercase"),
    lowercase: t("passwordRuleLowercase"),
    number: t("passwordRuleNumber"),
    valid: t("passwordValid"),
    invalid: t("passwordInvalid"),
    match: t("passwordMatch"),
    mismatch: t("passwordMismatch"),
  }), [t]);

  useEffect(() => {
    if (!resendAvailableAt || resendAvailableAt <= Date.now()) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [resendAvailableAt]);

  const run = (action: () => Promise<ActionResult>, onSuccess: (result: ActionResult) => void) => {
    startTransition(async () => {
      const result = await action();
      if (!result.success) {
        if (result.retryAfter) {
          setResendAvailableAt(Date.now() + result.retryAfter * 1000);
          setNow(Date.now());
        }
        toast.error(t("actionFailed"), result.error || t("unknownError"));
        return;
      }
      onSuccess(result);
    });
  };

  const sendCode = () => {
    run(
      () => initiateRegistration(submittedPhone),
      (result) => {
        setResendAvailableAt(Date.now() + (result.retryAfter || RESEND_WINDOW_SECONDS) * 1000);
        setNow(Date.now());
        setStep(2);
      },
    );
  };

  const resendCode = () => {
    if (resendSeconds > 0) return;
    run(
      () => resendOtpForRegistration(submittedPhone),
      (result) => {
        setResendAvailableAt(Date.now() + (result.retryAfter || RESEND_WINDOW_SECONDS) * 1000);
        setNow(Date.now());
        toast.success(t("codeResent"));
      },
    );
  };

  const complete = () => {
    if (!passwordValid || !passwordsMatch) {
      toast.error(t("actionFailed"), !passwordValid ? t("passwordInvalid") : t("passwordMismatch"));
      return;
    }

    run(
      () => completeRegistration({ phone: submittedPhone, password, confirmPassword }),
      () => {
        router.replace("/onboarding");
        router.refresh();
      },
    );
  };

  const stepLabels = [t("stepPhone"), t("stepCode"), t("stepPassword")];

  return (
    <div className="w-full">
      <div className="mb-7 grid grid-cols-3 gap-2" aria-label={t("progressLabel")}>
        {stepLabels.map((label, index) => {
          const number = index + 1;
          const active = number === step;
          const complete = number < step;
          return (
            <div key={label} className="min-w-0 text-center">
              <div className="mb-2 flex items-center">
                <span className={`h-1 flex-1 rounded-full transition-colors ${number <= step ? "bg-brand" : "bg-muted"}`} />
              </div>
              <span className={`text-[11px] font-bold transition-colors ${active ? "text-brand" : complete ? "text-foreground" : "text-muted-foreground"}`}>
                {label}
              </span>
            </div>
          );
        })}
      </div>

      <div key={step} className="animate-activation-step-in">
        {step === 1 && (
          <form onSubmit={(event) => { event.preventDefault(); sendCode(); }} className="grid gap-4">
            <div className="mb-1 flex items-center gap-3 rounded-2xl bg-brand/[0.06] p-4 text-brand">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand/10">
                <BrandMark className="h-7 w-auto" />
              </span>
              <div className="min-w-0">
                <p className="font-black text-foreground">{t("readyTitle")}</p>
                <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{t("readyDescription")}</p>
              </div>
            </div>

            <PhoneField
              id="activation-phone"
              label={t("phoneLabel")}
              countryLabel={t("countryCode")}
              placeholder={t("phonePlaceholder")}
              country={phoneCountry}
              value={phone}
              onCountryChange={setPhoneCountry}
              onChange={setPhone}
              disabled={isPending}
            />

            <SubmitButton pending={isPending}>{t("sendCode")}</SubmitButton>

            <p className="text-center text-[11px] leading-5 text-muted-foreground">
              {t("legalNotice")} {" "}
              <Link href="/terms" className="font-bold text-brand hover:underline">{t("termsLink")}</Link>
              {" "}{t("and")}{" "}
              <Link href="/privacy" className="font-bold text-brand hover:underline">{t("privacyLink")}</Link>
            </p>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={(event) => { event.preventDefault(); run(() => verifyOtpForRegistration(submittedPhone, otp), () => setStep(3)); }} className="grid gap-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-black text-foreground">{t("codeTitle")}</h2>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">{t("codeSentTo")} <span dir="ltr" className="font-bold text-foreground">{submittedPhone}</span></p>
              </div>
              <button type="button" onClick={() => { setStep(1); setOtp(""); }} disabled={isPending} className="inline-flex items-center gap-1 rounded-xl px-2 py-1.5 text-xs font-bold text-brand hover:bg-brand/10 disabled:opacity-50">
                <BackIcon className="size-3.5" /> {t("changeNumber")}
              </button>
            </div>

            <label className="grid gap-2 text-sm font-bold text-foreground">
              <span>{t("otpLabel")}</span>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={otp}
                onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 8))}
                placeholder={t("otpPlaceholder")}
                required
                disabled={isPending}
                className="h-14 rounded-2xl border border-border bg-background px-4 text-center text-lg font-black tracking-[0.35em] outline-none transition focus:border-brand focus:ring-3 focus:ring-brand/15 disabled:opacity-60"
                dir="ltr"
              />
            </label>

            <SubmitButton pending={isPending}>{t("verifyCode")}</SubmitButton>

            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 pt-1 text-xs font-bold">
              <button
                type="button"
                onClick={resendCode}
                disabled={isPending || resendSeconds > 0}
                className="inline-flex items-center gap-1.5 text-brand transition-opacity disabled:cursor-not-allowed disabled:text-muted-foreground"
              >
                <RotateCcw className="size-3.5" />
                {resendSeconds > 0 ? t("resendIn", { time: formatTimer(resendSeconds) }) : t("resendCode")}
              </button>
              {whatsappUrl && (
                <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-emerald-600 hover:underline">
                  <MessageCircle className="size-3.5" /> {t("whatsappHelp")}
                </a>
              )}
            </div>
          </form>
        )}

        {step === 3 && (
          <form onSubmit={(event) => { event.preventDefault(); complete(); }} className="grid gap-4">
            <div className="flex items-center gap-3 rounded-2xl bg-emerald-500/[0.06] p-4">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-500/10 text-emerald-600"><ShieldCheck className="size-5" /></span>
              <div>
                <h2 className="font-black text-foreground">{t("secureAccountTitle")}</h2>
                <p className="mt-0.5 text-xs text-muted-foreground">{t("secureAccountDescription")}</p>
              </div>
            </div>

            <label className="grid content-start gap-2 text-sm font-bold text-foreground">
              <span>{t("passwordLabel")}</span>
              <input
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                onFocus={() => setPasswordFocused(true)}
                onBlur={() => setPasswordFocused(false)}
                required
                disabled={isPending}
                className="h-12 rounded-2xl border border-border bg-background px-4 outline-none transition focus:border-brand focus:ring-3 focus:ring-brand/15 disabled:opacity-60"
              />
              <PasswordRequirements value={password} focused={passwordFocused} labels={passwordLabels} />
            </label>

            <label className="grid content-start gap-2 text-sm font-bold text-foreground">
              <span>{t("confirmPasswordLabel")}</span>
              <input
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                onFocus={() => setConfirmFocused(true)}
                onBlur={() => setConfirmFocused(false)}
                required
                disabled={isPending}
                className="h-12 rounded-2xl border border-border bg-background px-4 outline-none transition focus:border-brand focus:ring-3 focus:ring-brand/15 disabled:opacity-60"
              />
              <PasswordMatchStatus password={password} confirmation={confirmPassword} focused={confirmFocused} labels={passwordLabels} />
            </label>

            <SubmitButton pending={isPending}>
              <span className="inline-flex items-center gap-2"><Check className="size-4" />{t("completeRegistration")}</span>
            </SubmitButton>
          </form>
        )}
      </div>

      <p className="mt-6 text-center text-xs text-muted-foreground">
        {t("hasAccount")} <Link href="/login" className="font-bold text-brand hover:underline">{t("login")}</Link>
      </p>
    </div>
  );
}
