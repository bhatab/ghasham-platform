"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ArrowLeft, ArrowRight, RotateCcw, ShieldCheck } from "lucide-react";
import { SiWhatsapp } from "react-icons/si";

import { PhoneField, toInternationalPhone, type PhoneCountry } from "@/components/auth/PhoneField";
import OtpCodeInput from "@/components/auth/OtpCodeInput";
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

function SubmitButton({ pending, disabled = false, children }: { pending: boolean; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="submit"
      disabled={pending || disabled}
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

export default function SignupForm() {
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

  const startSharedCooldown = (result: ActionResult) => {
    setResendAvailableAt(Date.now() + (result.retryAfter || RESEND_WINDOW_SECONDS) * 1000);
    setNow(Date.now());
  };

  const sendCode = () => {
    run(
      () => initiateRegistration(submittedPhone),
      (result) => {
        startSharedCooldown(result);
        setOtp("");
        setStep(2);
      },
    );
  };

  const resendCode = (method: "sms" | "whatsapp") => {
    if (resendSeconds > 0) return;
    run(
      () => resendOtpForRegistration(submittedPhone, method),
      (result) => {
        startSharedCooldown(result);
        setOtp("");
        toast.success(method === "whatsapp" ? t("codeSentWhatsapp") : t("codeResent"));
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
              <p className="text-xs leading-5 text-muted-foreground">{t("readyDescription")}</p>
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
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (otp.length !== 6) return;
              run(() => verifyOtpForRegistration(submittedPhone, otp), () => setStep(3));
            }}
            className="grid gap-4"
          >
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs leading-5 text-muted-foreground">
                {t("codeSentTo")} <span dir="ltr" className="font-bold text-foreground">{submittedPhone}</span>
              </p>
              <button
                type="button"
                onClick={() => { setStep(1); setOtp(""); }}
                disabled={isPending}
                className="inline-flex items-center gap-1 rounded-xl px-2 py-1.5 text-xs font-bold text-brand hover:bg-brand/10 disabled:opacity-50"
              >
                <BackIcon className="size-3.5" /> {t("changeNumber")}
              </button>
            </div>

            <OtpCodeInput value={otp} onChange={setOtp} disabled={isPending} label={t("otpLabel")} />

            <SubmitButton pending={isPending} disabled={otp.length !== 6}>{t("verifyCode")}</SubmitButton>

            <div className="grid gap-2 pt-1 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => resendCode("sms")}
                disabled={isPending || resendSeconds > 0}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-border bg-background px-3 text-xs font-bold text-brand transition hover:bg-brand/5 disabled:cursor-not-allowed disabled:text-muted-foreground disabled:opacity-60"
              >
                <RotateCcw className="size-3.5" />
                {t("resendSms")}
              </button>
              <button
                type="button"
                onClick={() => resendCode("whatsapp")}
                disabled={isPending || resendSeconds > 0}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] px-3 text-xs font-bold text-emerald-700 transition hover:bg-emerald-500/10 disabled:cursor-not-allowed disabled:text-muted-foreground disabled:opacity-60 dark:text-emerald-400"
              >
                <SiWhatsapp className="size-4" />
                {t("sendWhatsapp")}
              </button>
            </div>

            {resendSeconds > 0 && (
              <p className="text-center text-[11px] font-bold tabular-nums text-muted-foreground">
                {t("resendAvailableIn", { time: formatTimer(resendSeconds) })}
              </p>
            )}
          </form>
        )}

        {step === 3 && (
          <form onSubmit={(event) => { event.preventDefault(); complete(); }} className="grid gap-4">
            <div className="flex items-center gap-3 rounded-2xl bg-emerald-500/[0.06] p-4">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-500/10 text-emerald-600">
                <ShieldCheck className="size-5" />
              </span>
              <p className="text-xs leading-5 text-muted-foreground">{t("secureAccountDescription")}</p>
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

            <SubmitButton pending={isPending}>{t("completeRegistration")}</SubmitButton>
          </form>
        )}
      </div>

      <p className="mt-6 text-center text-xs text-muted-foreground">
        {t("hasAccount")} <Link href="/login" className="font-bold text-brand hover:underline">{t("login")}</Link>
      </p>
    </div>
  );
}
