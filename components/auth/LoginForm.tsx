"use client";

import { Eye, EyeOff, MessageSquareText, RotateCcw } from "lucide-react";
import { useEffect, useMemo, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { SiWhatsapp } from "react-icons/si";
import { login, checkPhoneAccount, initiateRegistration, requestPasswordResetOtp, verifyPasswordResetOtp, completePasswordReset } from "@/actions/auth";
import { PhoneField, toInternationalPhone, type PhoneCountry } from "@/components/auth/PhoneField";
import SignupForm from "@/components/auth/SignupForm";
import OtpCodeInput from "@/components/auth/OtpCodeInput";
import { PasswordMatchStatus, PasswordRequirements } from "@/components/auth/PasswordRequirements";
import StableButtonContent from "@/components/ui/StableButtonContent";
import { useToast } from "@/components/ui/Toast";
import { passwordRuleState } from "@/lib/password";

type ResetStep = "otp" | "password";

export function LoginForm() {
  const t = useTranslations("Login");
  const router = useRouter();
  const toast = useToast();
  const [phoneCountry, setPhoneCountry] = useState<PhoneCountry>("SA");
  const [phone, setPhone] = useState("");
  const [accountExists, setAccountExists] = useState(false);
  const [signupPhone, setSignupPhone] = useState("");
  const [signupRetryAfter, setSignupRetryAfter] = useState(120);
  const [signupDeliveryMethod, setSignupDeliveryMethod] = useState<"sms" | "whatsapp">("sms");
  const [signupNames, setSignupNames] = useState({ firstName: "", lastName: "" });
  const [resetMode, setResetMode] = useState(false);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isPending, startTransition] = useTransition();
  const submittedPhone = toInternationalPhone(phoneCountry, phone);

  const continueWithPhone = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    startTransition(async () => {
      const status = await checkPhoneAccount(submittedPhone);
      if (!status.success) { toast.error(t("loginFailed"), status.error); return; }
      if (status.exists) { setAccountExists(true); return; }

      const activation = await initiateRegistration(submittedPhone);
      if (!activation.success && !activation.retryAfter) { toast.error(t("loginFailed"), activation.error); return; }
      setSignupRetryAfter(activation.retryAfter ?? 120);
      setSignupDeliveryMethod(activation.deliveryMethod === "whatsapp" ? "whatsapp" : activation.deliveryMethod === "sms" ? "sms" : submittedPhone.startsWith("+966") ? "sms" : "whatsapp");
      setSignupNames({ firstName: activation.firstName ?? "", lastName: activation.lastName ?? "" });
      setSignupPhone(submittedPhone);
    });
  };

  const handleLogin = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(async () => {
      const result = await login(formData);
      if (result?.error) { toast.error(t("loginFailed"), result.error); return; }
      if (result?.success) {
        if (result.accountRestored) toast.success(t("accountRestored"));
        router.replace(result.passwordChangeRequired ? "/change-password" : result.onboardingRequired ? "/onboarding" : "/");
        router.refresh();
      }
    });
  };

  const startReset = () => startTransition(async () => {
    const result = await requestPasswordResetOtp(submittedPhone);
    if (!result.success) { toast.error(t("loginFailed"), result.error); return; }
    setResetMode(true);
  });

  if (signupPhone) return <SignupForm initialPhone={signupPhone} initialRetryAfter={signupRetryAfter} initialDeliveryMethod={signupDeliveryMethod} initialFirstName={signupNames.firstName} initialLastName={signupNames.lastName} />;
  if (resetMode) return <PasswordResetFlow phone={submittedPhone} onCancel={() => setResetMode(false)} />;

  return <form onSubmit={accountExists ? handleLogin : continueWithPhone} className="grid gap-4">
    <PhoneField id="login-phone" name="phone" label={t("phoneLabel")} countryLabel={t("countryCode")} placeholder={t("phonePlaceholder")} country={phoneCountry} value={phone} onCountryChange={(value) => { setPhoneCountry(value); setAccountExists(false); }} onChange={(value) => { setPhone(value); setAccountExists(false); }} disabled={isPending} />
    <input type="hidden" name="phoneCountry" value={phoneCountry} />
    <label aria-hidden={!accountExists} className={`grid gap-2 text-sm font-bold text-foreground ${accountExists ? "" : "sr-only"}`}><span>{t("passwordLabel")}</span><span className="relative block"><input type={showPassword ? "text" : "password"} name="password" autoComplete="current-password" placeholder={t("passwordPlaceholder")} value={password} onChange={(event) => setPassword(event.target.value)} required={accountExists} disabled={isPending} tabIndex={accountExists ? 0 : -1} className="h-12 w-full rounded-xl border border-border bg-background px-4 pe-12 outline-none transition focus:border-brand focus:ring-3 focus:ring-brand/15 disabled:opacity-60"/><button type="button" onClick={() => setShowPassword((visible) => !visible)} disabled={isPending} tabIndex={accountExists ? 0 : -1} aria-label={t(showPassword ? "hidePassword" : "showPassword")} className="absolute inset-y-0 end-2 grid w-10 place-items-center rounded-lg text-muted-foreground hover:bg-muted"><Eye className={`${showPassword ? "hidden" : "block"} size-4`} aria-hidden="true"/><EyeOff className={`${showPassword ? "block" : "hidden"} size-4`} aria-hidden="true"/></button></span></label>
    {accountExists && <button type="button" onClick={startReset} disabled={isPending} className="justify-self-start text-xs font-bold text-brand hover:underline">{t("forgotPassword")}</button>}
    <button type="submit" disabled={isPending || (accountExists && !password)} className="mt-1 h-12 rounded-xl bg-brand px-5 text-sm font-bold text-white transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"><StableButtonContent loading={isPending}>{accountExists ? t("submit") : t("phoneNext")}</StableButtonContent></button>
    {accountExists && <button type="button" onClick={() => { setAccountExists(false); setPassword(""); }} className="text-xs font-bold text-muted-foreground hover:text-brand">{t("changePhone")}</button>}
  </form>;
}

function PasswordResetFlow({ phone, onCancel }: { phone: string; onCancel: () => void }) {
  const t = useTranslations("Login");
  const signupT = useTranslations("Signup");
  const toast = useToast();
  const [step, setStep] = useState<ResetStep>("otp");
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [deliveryMethod, setDeliveryMethod] = useState<"sms" | "whatsapp">(phone.startsWith("+966") ? "sms" : "whatsapp");
  const [focused, setFocused] = useState(false);
  const [resendAt, setResendAt] = useState(() => Date.now() + 120_000);
  const [now, setNow] = useState(() => Date.now());
  const [pending, startTransition] = useTransition();
  const seconds = Math.max(0, Math.ceil((resendAt - now) / 1000));
  const alternateDeliveryMethod = deliveryMethod === "sms" ? "whatsapp" : "sms";
  const rules = passwordRuleState(password);
  const valid = rules.every(Boolean);
  const labels = useMemo(() => ({ length: signupT("passwordRuleLength"), uppercase: signupT("passwordRuleUppercase"), lowercase: signupT("passwordRuleLowercase"), number: signupT("passwordRuleNumber"), valid: signupT("passwordValid"), invalid: signupT("passwordInvalid"), match: signupT("passwordMatch"), mismatch: signupT("passwordMismatch") }), [signupT]);

  useEffect(() => { if (!seconds) return; const timer = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(timer); }, [seconds]);

  const resend = (method: "sms" | "whatsapp") => startTransition(async () => {
    const result = await requestPasswordResetOtp(phone, method);
    if (!result.success) { toast.error(t("loginFailed"), result.error); if (result.retryAfter) setResendAt(Date.now() + result.retryAfter * 1000); return; }
    setDeliveryMethod(method);
    setResendAt(Date.now() + (result.retryAfter ?? 120) * 1000);
    setNow(Date.now());
    setOtp("");
  });

  const verifyCode = (code: string) => startTransition(async () => {
    const result = await verifyPasswordResetOtp(phone, code);
    if (!result.success) { toast.error(t("loginFailed"), result.error); return; }
    setStep("password");
  });

  const verify = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); if (otp.length === 6) verifyCode(otp); };

  const save = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); startTransition(async () => {
    if (!valid || password !== confirmation) return;
    const result = await completePasswordReset({ phone, password, confirmPassword: confirmation });
    if (!result.success) { toast.error(t("loginFailed"), result.error); return; }
    toast.success(t("passwordResetComplete"));
    onCancel();
  }); };

  return <div className="grid gap-4"><div><h2 className="text-lg font-black">{t("resetTitle")}</h2><p className="mt-1 text-sm leading-6 text-muted-foreground">{t("resetDescription")}</p></div>
    {step === "otp" ? <form onSubmit={verify} className="grid gap-4"><p dir="ltr" className="text-xs font-bold text-muted-foreground">{phone}</p><OtpCodeInput value={otp} onChange={setOtp} disabled={pending} label={signupT("otpLabel")} onComplete={verifyCode}/><div className="grid grid-cols-2 gap-2"><button type="button" disabled={pending || seconds > 0} onClick={() => resend(deliveryMethod)} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-border px-2 text-xs font-bold disabled:opacity-50"><RotateCcw className="size-3.5"/>{signupT("resendShort")}</button><button type="button" disabled={pending || seconds > 0} onClick={() => resend(alternateDeliveryMethod)} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-emerald-500/30 px-2 text-xs font-bold text-emerald-700 disabled:opacity-50 dark:text-emerald-400">{alternateDeliveryMethod === "whatsapp" ? <SiWhatsapp className="size-4"/> : <MessageSquareText className="size-4"/>}{signupT(alternateDeliveryMethod === "whatsapp" ? "sendWhatsappShort" : "sendSmsShort")}</button></div>{seconds > 0 && <p className="text-center text-xs tabular-nums text-muted-foreground">{signupT("resendAvailableIn", { time: `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}` })}</p>}</form> : <form onSubmit={save} className="grid gap-4"><label className="grid gap-2 text-sm font-bold"><span>{signupT("passwordLabel")}</span><input type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} required className="h-12 rounded-xl border border-border bg-background px-4 outline-none focus:border-brand"/><PasswordRequirements value={password} focused={focused} labels={labels}/></label><label className="grid gap-2 text-sm font-bold"><span>{signupT("confirmPasswordLabel")}</span><input type="password" autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} required className="h-12 rounded-xl border border-border bg-background px-4 outline-none focus:border-brand"/><PasswordMatchStatus password={password} confirmation={confirmation} labels={labels}/></label><button type="submit" disabled={pending || !valid || password !== confirmation} className="h-11 rounded-xl bg-brand px-4 text-sm font-bold text-white disabled:opacity-50"><StableButtonContent loading={pending}>{t("saveNewPassword")}</StableButtonContent></button></form>}
    <button type="button" onClick={onCancel} disabled={pending} className="text-xs font-bold text-muted-foreground hover:text-brand">{t("changePhone")}</button>
  </div>;
}
