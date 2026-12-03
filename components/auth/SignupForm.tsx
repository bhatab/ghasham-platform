"use client";

import { useEffect, useMemo, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ArrowLeft, ArrowRight, MessageSquareText, Mars, RotateCcw, Venus } from "lucide-react";
import { SiWhatsapp } from "react-icons/si";

import { PhoneField, getPhoneParts, toInternationalPhone, type PhoneCountry } from "@/components/auth/PhoneField";
import OtpCodeInput from "@/components/auth/OtpCodeInput";
import StableButtonContent from "@/components/ui/StableButtonContent";
import {
  PasswordMatchStatus,
  PasswordRequirements,
} from "@/components/auth/PasswordRequirements";
import { useToast } from "@/components/ui/Toast";
import { passwordRuleState } from "@/lib/password";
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
  deliveryMethod?: "sms" | "whatsapp";
};

function formatTimer(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}

function SubmitButton({ pending, disabled = false, children }: { pending: boolean; disabled?: boolean; children: ReactNode }) {
  return (
    <button
      type="submit"
      disabled={pending || disabled}
      className="activation-primary-button group relative mt-1 inline-flex h-12 items-center justify-center overflow-hidden rounded-2xl bg-brand px-5 text-sm font-black text-white transition-all hover:-translate-y-0.5 hover:bg-brand-hover disabled:pointer-events-none"
    >
      <StableButtonContent loading={pending} loaderClassName="h-6 w-auto">{children}</StableButtonContent>
    </button>
  );
}

export default function SignupForm({ initialPhone, initialRetryAfter = 120, initialDeliveryMethod, initialFirstName = "", initialLastName = "" }: { initialPhone?: string; initialRetryAfter?: number; initialDeliveryMethod?: "sms" | "whatsapp"; initialFirstName?: string; initialLastName?: string }) {
  const t = useTranslations("Signup");
  const locale = useLocale();
  const router = useRouter();
  const toast = useToast();
  const [step, setStep] = useState<1 | 2 | 3 | 4>(initialPhone ? 2 : 1);
  const initialPhoneParts = initialPhone ? getPhoneParts(initialPhone) : { country: "SA" as PhoneCountry, localNumber: "" };
  const [phoneCountry, setPhoneCountry] = useState<PhoneCountry>(initialPhoneParts.country);
  const [phone, setPhone] = useState(initialPhoneParts.localNumber);
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordFocused, setPasswordFocused] = useState(false);
  const [resendAvailableAt, setResendAvailableAt] = useState(() => initialPhone ? Date.now() + initialRetryAfter * 1000 : 0);
  const [now, setNow] = useState(() => Date.now());
  const [isPending, startTransition] = useTransition();
  const [pendingResendMethod, setPendingResendMethod] = useState<"sms" | "whatsapp" | null>(null);
  const [deliveryMethod, setDeliveryMethod] = useState<"sms" | "whatsapp">(initialDeliveryMethod ?? (initialPhone?.startsWith("+966") ? "sms" : "whatsapp"));
  const [acceptedLegalPolicies, setAcceptedLegalPolicies] = useState(false);
  const [firstName, setFirstName] = useState(initialFirstName);
  const [lastName, setLastName] = useState(initialLastName);
  const [gender, setGender] = useState<"male" | "female" | null>(null);

  const submittedPhone = toInternationalPhone(phoneCountry, phone);
  const passwordRules = passwordRuleState(password);
  const passwordValid = passwordRules.every(Boolean);
  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword;
  const resendSeconds = Math.max(0, Math.ceil((resendAvailableAt - now) / 1000));
  const BackIcon = locale === "ar" ? ArrowRight : ArrowLeft;
  const alternateDeliveryMethod = deliveryMethod === "sms" ? "whatsapp" : "sms";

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

  const run = (
    action: () => Promise<ActionResult>,
    onSuccess: (result: ActionResult) => void,
    onFinally?: () => void,
  ) => {
    startTransition(async () => {
      const result = await action();
      if (!result.success) {
        if (result.retryAfter) {
          setResendAvailableAt(Date.now() + result.retryAfter * 1000);
          setNow(Date.now());
        }
        toast.error(t("actionFailed"), result.error || t("unknownError"));
        onFinally?.();
        return;
      }
      onSuccess(result);
      onFinally?.();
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
        if (result.deliveryMethod) setDeliveryMethod(result.deliveryMethod);
        startSharedCooldown(result);
        setOtp("");
        setStep(2);
      },
    );
  };

  const resendCode = (method: "sms" | "whatsapp") => {
    if (resendSeconds > 0) return;
    setPendingResendMethod(method);
    run(
      () => resendOtpForRegistration(submittedPhone, method),
      (result) => {
        setDeliveryMethod(method);
        startSharedCooldown(result);
        setOtp("");
        toast.success(method === "whatsapp" ? t("codeSentWhatsapp") : t("codeResent"));
      },
      () => setPendingResendMethod(null),
    );
  };

  const complete = () => {
    if (!acceptedLegalPolicies) {
      toast.error(t("actionFailed"), t("legalConsentRequired"));
      return;
    }
    if (!passwordValid || !passwordsMatch) {
      toast.error(t("actionFailed"), !passwordValid ? t("passwordInvalid") : t("passwordMismatch"));
      return;
    }

    run(
      () => completeRegistration({ phone: submittedPhone, password, confirmPassword, firstName, lastName, gender, acceptedLegalPolicies }),
      () => {
        router.replace("/onboarding");
        router.refresh();
      },
    );
  };

  const stepLabels = [t("stepCode"), t("stepProfile"), t("stepPassword")];

  return (
    <div className="w-full">
      {step > 1 && <div className="mb-5"><h2 className="text-xl font-black text-foreground">{t("title")}</h2><p className="mt-1 text-sm text-muted-foreground">{t("description")}</p></div>}
      {step > 1 && <div className="mb-7 grid grid-cols-3 gap-2" aria-label={t("progressLabel")}>
        {stepLabels.map((label, index) => {
          const number = index + 2;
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
      </div>}

      <div key={step} className="animate-activation-step-in">
        {step === 1 && (
          <form onSubmit={(event) => { event.preventDefault(); sendCode(); }} className="grid gap-4">
            <p className="mb-1 text-sm leading-6 text-muted-foreground">
              {t("readyDescription")}
            </p>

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

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => resendCode(deliveryMethod)}
                disabled={isPending || resendSeconds > 0}
                className="inline-flex h-10 min-w-0 items-center justify-center gap-1.5 rounded-xl border border-border bg-background px-2 text-xs font-bold text-brand transition hover:bg-brand/5 disabled:cursor-not-allowed disabled:text-muted-foreground disabled:opacity-60"
              >
                <StableButtonContent loading={pendingResendMethod === deliveryMethod}>
                  <RotateCcw className="size-3.5" />
                  <span className="truncate">{t("resendShort")}</span>
                </StableButtonContent>
              </button>
              <button
                type="button"
                onClick={() => resendCode(alternateDeliveryMethod)}
                disabled={isPending || resendSeconds > 0}
                className="inline-flex h-10 min-w-0 items-center justify-center gap-1.5 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] px-2 text-xs font-bold text-emerald-700 transition hover:bg-emerald-500/10 disabled:cursor-not-allowed disabled:text-muted-foreground disabled:opacity-60 dark:text-emerald-400"
              >
                <StableButtonContent loading={pendingResendMethod === alternateDeliveryMethod}>
                  {alternateDeliveryMethod === "whatsapp" ? <SiWhatsapp className="size-4 shrink-0" /> : <MessageSquareText className="size-3.5 shrink-0" />}
                  <span className="truncate">{t(alternateDeliveryMethod === "whatsapp" ? "sendWhatsappShort" : "sendSmsShort")}</span>
                </StableButtonContent>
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
          <form onSubmit={(event) => { event.preventDefault(); if (firstName.trim() && lastName.trim()) setStep(4); }} className="grid gap-4">
            <p className="text-sm leading-6 text-muted-foreground">{t("identityDescription")}</p>
            <label className="grid gap-2 text-sm font-bold text-foreground"><span>{t("firstNameLabel")}</span><input autoComplete="given-name" value={firstName} onChange={(event) => setFirstName(event.target.value)} required maxLength={80} disabled={isPending} className="h-12 rounded-2xl border border-border bg-background px-4 outline-none focus:border-brand focus:ring-3 focus:ring-brand/15" /></label>
            <label className="grid gap-2 text-sm font-bold text-foreground"><span>{t("lastNameLabel")}</span><input autoComplete="family-name" value={lastName} onChange={(event) => setLastName(event.target.value)} required maxLength={80} disabled={isPending} className="h-12 rounded-2xl border border-border bg-background px-4 outline-none focus:border-brand focus:ring-3 focus:ring-brand/15" /></label>
            <fieldset className="grid gap-2"><legend className="text-sm font-bold">{t("genderLabel")}</legend><div className="grid grid-cols-2 gap-3"><button type="button" aria-pressed={gender === "male"} onClick={() => setGender(gender === "male" ? null : "male")} className={`flex h-12 items-center justify-center gap-2 rounded-xl border text-sm font-bold transition ${gender === "male" ? "border-brand bg-brand/10 text-brand" : "border-border hover:bg-muted"}`}><Mars className="size-4"/>{t("male")}</button><button type="button" aria-pressed={gender === "female"} onClick={() => setGender(gender === "female" ? null : "female")} className={`flex h-12 items-center justify-center gap-2 rounded-xl border text-sm font-bold transition ${gender === "female" ? "border-brand bg-brand/10 text-brand" : "border-border hover:bg-muted"}`}><Venus className="size-4"/>{t("female")}</button></div><p className="text-xs text-muted-foreground">{t("genderOptional")}</p></fieldset>
            <SubmitButton pending={isPending} disabled={!firstName.trim() || !lastName.trim()}>{t("next")}</SubmitButton>
          </form>
        )}

        {step === 4 && (
          <form onSubmit={(event) => { event.preventDefault(); complete(); }} className="grid gap-4">
            <p className="text-sm leading-6 text-muted-foreground">
              {t("secureAccountDescription")}
            </p>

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
                required
                disabled={isPending}
                className="h-12 rounded-2xl border border-border bg-background px-4 outline-none transition focus:border-brand focus:ring-3 focus:ring-brand/15 disabled:opacity-60"
              />
              <PasswordMatchStatus password={password} confirmation={confirmPassword} labels={passwordLabels} />
            </label>

            <label className="flex items-start gap-3 rounded-2xl border border-border bg-muted/20 p-4 text-sm leading-6">
              <input
                type="checkbox"
                required
                checked={acceptedLegalPolicies}
                onChange={(event) => setAcceptedLegalPolicies(event.target.checked)}
                disabled={isPending}
                className="mt-1 size-4 shrink-0 accent-brand"
              />
              <span>
                {t("legalConsentPrefix")} {" "}
                <Link href="/terms" target="_blank" className="font-bold text-brand underline underline-offset-2">{t("termsLink")}</Link>
                {" "}{t("and")}{" "}
                <Link href="/privacy" target="_blank" className="font-bold text-brand underline underline-offset-2">{t("privacyLink")}</Link>
              </span>
            </label>

            <SubmitButton pending={isPending} disabled={!acceptedLegalPolicies}>{t("createAccount")}</SubmitButton>
          </form>
        )}
      </div>

      <div className="mt-6 text-center">
        <p className="text-xs text-muted-foreground">{t("hasAccount")}</p>
        <Link href="/login" className="mt-2 inline-flex h-10 items-center justify-center rounded-xl border border-border px-4 text-xs font-bold text-foreground transition hover:border-brand/40 hover:bg-brand/5">{t("login")}</Link>
      </div>
    </div>
  );
}
