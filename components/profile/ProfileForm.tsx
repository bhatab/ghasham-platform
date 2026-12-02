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

import { updateProfile } from "@/actions/auth";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import StableButtonContent from "@/components/ui/StableButtonContent";
import { passwordRuleState } from "@/lib/password";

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
            <div className="grid gap-2 text-sm font-semibold text-foreground sm:col-span-2">
              <span>{labels.phoneNumber}</span>
              <div dir="ltr" className="cursor-not-allowed rounded-xl border border-border bg-muted/60 px-3 py-2.5 text-muted-foreground">{phone}</div>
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

    </div>
  );
}
