"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  CheckCircle2,
  Pencil,
  X,
  XCircle,
} from "lucide-react";

import { confirmPhoneUpdateOtp, sendPhoneUpdateOtp, updateProfile } from "@/actions/auth";
import { useToast } from "@/components/ui/Toast";
import StableButtonContent from "@/components/ui/StableButtonContent";
import { passwordRuleState } from "@/lib/password";
import OtpCodeInput from "@/components/auth/OtpCodeInput";

interface ProfileFormProps {
  firstName: string;
  lastName: string;
  phone: string;
  labels: {
    editProfile: string;
    editName: string;
    passwordTitle: string;
    cancel: string;
    firstName: string;
    lastName: string;
    phoneNumber: string;
    changePhone: string;
    newPhone: string;
    sendPhoneCode: string;
    verifyPhoneCode: string;
    phoneCodeSent: string;
    confirmPhoneChangeTitle: string;
    confirmPhoneChangeBody: string;
    confirmPhoneChange: string;
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
    saveChanges: string;
    saved: string;
    updateFailed: string;
    passwordSaved: string;
    passwordRuleLength: string;
    passwordRuleUppercase: string;
    passwordRuleLowercase: string;
    passwordRuleNumber: string;
    passwordValid: string;
    passwordInvalid: string;
    passwordMatch: string;
    passwordMismatch: string;
  };
}

function RuleLine({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <div className={`flex items-center gap-2 text-xs font-semibold ${ok ? "text-emerald-600" : "text-destructive"}`}>
      {ok ? <CheckCircle2 className="size-4" /> : <XCircle className="size-4" />}
      <span>{children}</span>
    </div>
  );
}

export default function ProfileForm({
  firstName,
  lastName,
  phone,
  labels,
}: ProfileFormProps) {
  const toast = useToast();
  const router = useRouter();
  const [isEditingName, setIsEditingName] = useState(false);
  const [isNamePending, setIsNamePending] = useState(false);
  const [isPasswordPending, setIsPasswordPending] = useState(false);
  const [currentFirstName, setCurrentFirstName] = useState(firstName);
  const [currentLastName, setCurrentLastName] = useState(lastName);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [newPasswordFocused, setNewPasswordFocused] = useState(false);
  const [confirmFocused, setConfirmFocused] = useState(false);
  const [newPhone, setNewPhone] = useState("");
  const [phoneOtp, setPhoneOtp] = useState("");
  const [phoneOtpSent, setPhoneOtpSent] = useState(false);
  const [phonePending, setPhonePending] = useState(false);
  const [phoneChangeConfirmationOpen, setPhoneChangeConfirmationOpen] = useState(false);

  const rules = passwordRuleState(newPassword);
  const isPasswordValid = rules.every(Boolean);
  const passwordsMatch = confirmPassword.length > 0 && newPassword === confirmPassword;

  const handleNameSubmit = async (formData: FormData) => {
    setIsNamePending(true);
    const result = await updateProfile(formData);
    setIsNamePending(false);

    if (result.error) {
      toast.error(labels.updateFailed, result.error);
      return;
    }

    setCurrentFirstName(String(formData.get("firstName") || "").trim());
    setCurrentLastName(String(formData.get("lastName") || "").trim());
    setIsEditingName(false);
    toast.success(labels.saved);
    router.refresh();
  };

  const handlePasswordSubmit = async (formData: FormData) => {
    if (!isPasswordValid || !passwordsMatch) {
      toast.error(labels.updateFailed, !isPasswordValid ? labels.passwordInvalid : labels.passwordMismatch);
      return;
    }

    setIsPasswordPending(true);
    const result = await updateProfile(formData);
    setIsPasswordPending(false);

    if (result.error) {
      toast.error(labels.updateFailed, result.error);
      return;
    }

    setNewPassword("");
    setConfirmPassword("");
    toast.success(labels.passwordSaved);
  };

  const sendPhoneCode = async () => {
    setPhonePending(true);
    const result = await sendPhoneUpdateOtp(newPhone);
    setPhonePending(false);
    if (!result.success) { toast.error(labels.updateFailed, result.error); return; }
    setPhoneOtpSent(true);
    setPhoneOtp("");
    toast.success(labels.phoneCodeSent);
  };

  const verifyPhoneCode = async (code: string) => {
    if (code.length !== 6 || phonePending) return;
    setPhonePending(true);
    const result = await confirmPhoneUpdateOtp(newPhone, code);
    setPhonePending(false);
    if (!result.success) { setPhoneOtp(""); toast.error(labels.updateFailed, result.error); return; }
    setPhoneOtpSent(false);
    setPhoneOtp("");
    setNewPhone("");
    toast.success(labels.saved);
    router.refresh();
  };

  return (
    <div className="grid gap-6">
      <section className="rounded-3xl border border-border/70 bg-card p-6 shadow-sm">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-black text-foreground">{labels.editProfile}</h2>
          </div>
          <button
            type="button"
            onClick={() => setIsEditingName((editing) => !editing)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            aria-label={isEditingName ? labels.cancel : labels.editName}
            title={isEditingName ? labels.cancel : labels.editName}
          >
            {isEditingName ? <X className="h-4 w-4" /> : <Pencil className="h-4 w-4" />}
          </button>
        </div>

        {!isEditingName ? (
          <dl className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl bg-muted/60 p-4">
              <dt className="text-xs font-semibold text-muted-foreground">{labels.firstName}</dt>
              <dd className="mt-1 font-bold text-foreground">{currentFirstName || "-"}</dd>
            </div>
            <div className="rounded-2xl bg-muted/60 p-4">
              <dt className="text-xs font-semibold text-muted-foreground">{labels.lastName}</dt>
              <dd className="mt-1 font-bold text-foreground">{currentLastName || "-"}</dd>
            </div>
            <div className="rounded-2xl bg-muted/60 p-4 sm:col-span-2">
              <dt className="text-xs font-semibold text-muted-foreground">{labels.phoneNumber}</dt>
              <dd className="mt-1 font-bold text-foreground" dir="ltr">{phone}</dd>
            </div>
          </dl>
        ) : (
          <form action={handleNameSubmit} className="mt-5 grid gap-4 sm:grid-cols-2">
            <label className="grid gap-2 text-sm font-semibold text-foreground">
              {labels.firstName}
              <input
                name="firstName"
                value={currentFirstName}
                onChange={(event) => setCurrentFirstName(event.target.value)}
                className="rounded-xl border border-border bg-background px-3 py-2.5 outline-none transition-colors focus:border-brand"
              />
            </label>
            <label className="grid gap-2 text-sm font-semibold text-foreground">
              {labels.lastName}
              <input
                name="lastName"
                value={currentLastName}
                onChange={(event) => setCurrentLastName(event.target.value)}
                className="rounded-xl border border-border bg-background px-3 py-2.5 outline-none transition-colors focus:border-brand"
              />
            </label>
            <div className="grid gap-3 text-sm font-semibold text-foreground sm:col-span-2">
              <span>{labels.phoneNumber}: <bdi dir="ltr">{phone}</bdi></span>
              <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
                <input type="tel" value={newPhone} onChange={(event) => setNewPhone(event.target.value.replace(/[^+\d٠-٩۰-۹]/g, ""))} autoComplete="tel" inputMode="tel" placeholder="+9665…" dir="ltr" aria-label={labels.newPhone} className="min-h-11 rounded-xl border border-border bg-background px-3 py-2.5 text-start outline-none focus:border-brand" />
                <button type="button" onClick={() => setPhoneChangeConfirmationOpen(true)} disabled={phonePending || newPhone.length < 8} className="min-h-11 rounded-xl border border-brand/25 px-4 text-sm font-black text-brand hover:bg-brand/5 disabled:opacity-50">{labels.changePhone}</button>
              </div>
              {phoneOtpSent && <div className="rounded-2xl border border-brand/15 bg-brand/[0.035] p-4"><p className="mb-3 text-xs font-bold text-muted-foreground">{labels.phoneCodeSent}</p><OtpCodeInput value={phoneOtp} onChange={setPhoneOtp} disabled={phonePending} label={labels.verifyPhoneCode} onComplete={verifyPhoneCode} /></div>}
            </div>
            <button
              type="submit"
              disabled={isNamePending}
              className="inline-flex w-fit items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-brand-hover disabled:pointer-events-none disabled:opacity-50 sm:col-span-2"
            >
              <StableButtonContent loading={isNamePending}>
                <Check className="h-4 w-4" />
                <span>{labels.saveChanges}</span>
              </StableButtonContent>
            </button>
          </form>
        )}
      </section>

      <section className="rounded-3xl border border-border/70 bg-card p-6 shadow-sm">
        <div>
          <h2 className="text-lg font-black text-foreground">{labels.passwordTitle}</h2>
        </div>

        <form action={handlePasswordSubmit} className="mt-5 grid gap-4">
          <label className="grid gap-2 text-sm font-semibold text-foreground">
            {labels.currentPassword}
            <input
              name="currentPassword"
              type="password"
              autoComplete="current-password"
              required
              className="rounded-xl border border-border bg-background px-3 py-2.5 outline-none transition-colors focus:border-brand"
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="grid content-start gap-2 text-sm font-semibold text-foreground">
              {labels.newPassword}
              <input
                name="newPassword"
                type="password"
                autoComplete="new-password"
                required
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                onFocus={() => setNewPasswordFocused(true)}
                onBlur={() => setNewPasswordFocused(false)}
                className="rounded-xl border border-border bg-background px-3 py-2.5 outline-none transition-colors focus:border-brand"
              />
              {newPassword.length > 0 && newPasswordFocused && (
                <div className="grid gap-1.5 pt-1">
                  <RuleLine ok={rules[0]}>{labels.passwordRuleLength}</RuleLine>
                  <RuleLine ok={rules[1]}>{labels.passwordRuleUppercase}</RuleLine>
                  <RuleLine ok={rules[2]}>{labels.passwordRuleLowercase}</RuleLine>
                  <RuleLine ok={rules[3]}>{labels.passwordRuleNumber}</RuleLine>
                </div>
              )}
              {newPassword.length > 0 && !newPasswordFocused && (
                <RuleLine ok={isPasswordValid}>{isPasswordValid ? labels.passwordValid : labels.passwordInvalid}</RuleLine>
              )}
            </label>

            <label className="grid content-start gap-2 text-sm font-semibold text-foreground">
              {labels.confirmPassword}
              <input
                name="confirmPassword"
                type="password"
                autoComplete="new-password"
                required
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                onFocus={() => setConfirmFocused(true)}
                onBlur={() => setConfirmFocused(false)}
                className="rounded-xl border border-border bg-background px-3 py-2.5 outline-none transition-colors focus:border-brand"
              />
              {confirmPassword.length > 0 && confirmFocused && (
                <RuleLine ok={passwordsMatch}>{passwordsMatch ? labels.passwordMatch : labels.passwordMismatch}</RuleLine>
              )}
              {confirmPassword.length > 0 && !confirmFocused && (
                <RuleLine ok={passwordsMatch}>{passwordsMatch ? labels.passwordMatch : labels.passwordMismatch}</RuleLine>
              )}
            </label>
          </div>

          <button
            type="submit"
            disabled={isPasswordPending}
            className="w-fit rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-brand-hover disabled:pointer-events-none disabled:opacity-50"
          >
            <StableButtonContent loading={isPasswordPending}>{labels.saveChanges}</StableButtonContent>
          </button>
        </form>
      </section>

      {phoneChangeConfirmationOpen && <div className="fixed inset-0 z-[400] grid place-items-center bg-black/50 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setPhoneChangeConfirmationOpen(false); }}><section role="dialog" aria-modal="true" aria-labelledby="phone-change-title" className="w-full max-w-md rounded-3xl border border-border bg-card p-6 shadow-2xl"><h2 id="phone-change-title" className="text-lg font-black">{labels.confirmPhoneChangeTitle}</h2><p className="mt-2 text-sm leading-7 text-muted-foreground">{labels.confirmPhoneChangeBody}</p><div className="mt-6 flex justify-end gap-3"><button type="button" onClick={() => setPhoneChangeConfirmationOpen(false)} className="min-h-11 rounded-xl border border-border px-4 text-sm font-bold hover:bg-muted">{labels.cancel}</button><button type="button" disabled={phonePending} onClick={() => { setPhoneChangeConfirmationOpen(false); void sendPhoneCode(); }} className="min-h-11 rounded-xl bg-brand px-4 text-sm font-bold text-white hover:bg-brand-hover disabled:opacity-50"><StableButtonContent loading={phonePending}>{labels.confirmPhoneChange}</StableButtonContent></button></div></section></div>}
    </div>
  );
}
