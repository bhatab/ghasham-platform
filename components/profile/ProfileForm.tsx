"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Pencil,
  Trash2,
  X,
  XCircle,
} from "lucide-react";

import { requestAccountDeletion, updateProfile } from "@/actions/auth";
import ProfileAvatarSettings from "@/components/profile/ProfileAvatarSettings";
import { useToast } from "@/components/ui/Toast";

interface ProfileFormProps {
  firstName: string;
  lastName: string;
  phone: string;
  avatar?: string | null;
  labels: {
    editProfile: string;
    editName: string;
    passwordTitle: string;
    passwordDescription: string;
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
    avatarTitle: string;
    avatarDescription: string;
    changeAvatar: string;
    removeAvatar: string;
    avatarRemoved: string;
    randomizeAvatar: string;
    avatarSkin: string;
    avatarHair: string;
    avatarHairColor: string;
    avatarHeadwearColor: string;
    avatarEyes: string;
    avatarEyebrows: string;
    avatarMouth: string;
    avatarFacialHair: string;
    avatarAccessory: string;
    avatarOutfit: string;
    avatarOutfitColor: string;
    avatarBackground: string;
    saveAvatar: string;
    avatarSaved: string;
    deleteTitle: string;
    deleteDescription: string;
    deleteAccount: string;
    deleteConfirmTitle: string;
    deleteConfirmDescription: string;
    deleteGrace: string;
    deletePrivacy: string;
    deletePasswordLabel: string;
    deletePasswordPlaceholder: string;
    deleteFinalButton: string;
    deleting: string;
    deletionScheduled: string;
  };
}

const passwordRules = (value: string) => [
  value.length >= 8,
  /[A-Z]/.test(value),
  /[a-z]/.test(value),
  /\d/.test(value),
];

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
  avatar,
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
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [isDeletePending, startDeleteTransition] = useTransition();

  const rules = passwordRules(newPassword);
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

  const handleDelete = () => {
    startDeleteTransition(async () => {
      const result = await requestAccountDeletion(deletePassword);
      if (!result?.success) {
        toast.error(labels.updateFailed, result?.error);
        return;
      }

      toast.warning(labels.deletionScheduled, labels.deleteGrace);
      setDeleteOpen(false);
      setDeletePassword("");
      router.replace("/login");
      router.refresh();
    });
  };

  return (
    <div className="grid gap-6">
      <ProfileAvatarSettings
        avatar={avatar}
        labels={{
          sectionTitle: labels.avatarTitle,
          sectionDescription: labels.avatarDescription,
          changeAvatar: labels.changeAvatar,
          removeAvatar: labels.removeAvatar,
          saved: labels.avatarSaved,
          removed: labels.avatarRemoved,
          failed: labels.updateFailed,
          title: labels.changeAvatar,
          description: labels.avatarDescription,
          skin: labels.avatarSkin,
          hair: labels.avatarHair,
          hairColor: labels.avatarHairColor,
          headwearColor: labels.avatarHeadwearColor,
          eyes: labels.avatarEyes,
          eyebrows: labels.avatarEyebrows,
          mouth: labels.avatarMouth,
          facialHair: labels.avatarFacialHair,
          accessories: labels.avatarAccessory,
          clothes: labels.avatarOutfit,
          clothesColor: labels.avatarOutfitColor,
          background: labels.avatarBackground,
          randomize: labels.randomizeAvatar,
          save: labels.saveAvatar,
          cancel: labels.cancel,
        }}
      />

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
              <Check className="h-4 w-4" />
              {labels.saveChanges}
            </button>
          </form>
        )}
      </section>

      <section className="rounded-3xl border border-border/70 bg-card p-6 shadow-sm">
        <div>
          <h2 className="text-lg font-black text-foreground">{labels.passwordTitle}</h2>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">{labels.passwordDescription}</p>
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
            {labels.saveChanges}
          </button>
        </form>
      </section>

      <section className="rounded-3xl border border-destructive/25 bg-card p-6 shadow-sm">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 grid size-10 shrink-0 place-items-center rounded-xl bg-destructive/10 text-destructive">
                <Trash2 className="size-5" />
              </div>
              <div>
                <h2 className="font-black text-foreground">{labels.deleteTitle}</h2>
                <p className="mt-1 max-w-xl text-sm leading-6 text-muted-foreground">{labels.deleteDescription}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              className="shrink-0 rounded-xl border border-destructive/30 px-4 py-2.5 text-sm font-bold text-destructive transition-colors hover:bg-destructive/10"
            >
              {labels.deleteAccount}
            </button>
          </div>
        </section>

      {deleteOpen && (
        <div className="fixed inset-0 z-[100] grid place-items-center bg-black/45 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="delete-account-title">
          <div className="w-full max-w-md rounded-3xl border border-border bg-card p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div className="grid size-11 shrink-0 place-items-center rounded-2xl bg-destructive/10 text-destructive">
                <AlertTriangle className="size-5" />
              </div>
              <button type="button" onClick={() => setDeleteOpen(false)} className="grid size-9 place-items-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={labels.cancel}>
                <X className="size-4" />
              </button>
            </div>

            <h3 id="delete-account-title" className="mt-4 text-xl font-black text-foreground">{labels.deleteConfirmTitle}</h3>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{labels.deleteConfirmDescription}</p>

            <div className="mt-4 grid gap-2 rounded-2xl border border-destructive/15 bg-destructive/5 p-4 text-sm leading-6">
              <p className="font-bold text-foreground">{labels.deleteGrace}</p>
              <p className="text-muted-foreground">{labels.deletePrivacy}</p>
            </div>

            <label className="mt-5 grid gap-2 text-sm font-bold text-foreground">
              {labels.deletePasswordLabel}
              <input
                type="password"
                autoComplete="current-password"
                value={deletePassword}
                onChange={(event) => setDeletePassword(event.target.value)}
                placeholder={labels.deletePasswordPlaceholder}
                className="h-11 rounded-xl border border-border bg-background px-3 outline-none transition-colors focus:border-destructive"
              />
            </label>

            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={handleDelete}
                disabled={isDeletePending || !deletePassword}
                className="flex-1 rounded-xl bg-destructive px-4 py-2.5 text-sm font-bold text-white transition-opacity disabled:pointer-events-none disabled:opacity-50"
              >
                {isDeletePending ? labels.deleting : labels.deleteFinalButton}
              </button>
              <button type="button" onClick={() => setDeleteOpen(false)} disabled={isDeletePending} className="rounded-xl border border-border px-4 py-2.5 text-sm font-bold text-foreground hover:bg-muted disabled:opacity-50">
                {labels.cancel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
