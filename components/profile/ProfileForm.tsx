"use client";

import { useState } from "react";
import { Check, Pencil, X } from "lucide-react";

import { updateProfile } from "@/actions/auth";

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
  };
}

export default function ProfileForm({
  firstName,
  lastName,
  phone,
  labels,
}: ProfileFormProps) {
  const [isEditingName, setIsEditingName] = useState(false);
  const [nameMessage, setNameMessage] = useState<string | null>(null);
  const [passwordMessage, setPasswordMessage] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [isNamePending, setIsNamePending] = useState(false);
  const [isPasswordPending, setIsPasswordPending] = useState(false);
  const [currentFirstName, setCurrentFirstName] = useState(firstName);
  const [currentLastName, setCurrentLastName] = useState(lastName);

  const handleNameSubmit = async (formData: FormData) => {
    setNameMessage(null);
    setNameError(null);
    setIsNamePending(true);
    const result = await updateProfile(formData);
    setIsNamePending(false);

    if (result.error) {
      setNameError(result.error);
      return;
    }

    setCurrentFirstName(String(formData.get("firstName") || "").trim());
    setCurrentLastName(String(formData.get("lastName") || "").trim());
    setNameMessage(labels.saved);
    setIsEditingName(false);
  };

  const handlePasswordSubmit = async (formData: FormData) => {
    setPasswordMessage(null);
    setPasswordError(null);
    setIsPasswordPending(true);
    const result = await updateProfile(formData);
    setIsPasswordPending(false);

    if (result.error) {
      setPasswordError(result.error);
      return;
    }

    setPasswordMessage(labels.saved);
  };

  return (
    <div className="grid gap-6">
      <section className="rounded-3xl border border-border/70 bg-card p-6 shadow-sm">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-lg font-black text-foreground">
            {labels.editProfile}
          </h2>
          <button
            type="button"
            onClick={() => {
              setNameError(null);
              setNameMessage(null);
              setIsEditingName((editing) => !editing);
            }}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            aria-label={isEditingName ? labels.cancel : labels.editName}
            title={isEditingName ? labels.cancel : labels.editName}
          >
            {isEditingName ? (
              <X className="h-4 w-4" />
            ) : (
              <Pencil className="h-4 w-4" />
            )}
          </button>
        </div>

        {!isEditingName ? (
          <dl className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl bg-muted/60 p-4">
              <dt className="text-xs font-semibold text-muted-foreground">
                {labels.firstName}
              </dt>
              <dd className="mt-1 font-bold text-foreground">
                {currentFirstName || "-"}
              </dd>
            </div>
            <div className="rounded-2xl bg-muted/60 p-4">
              <dt className="text-xs font-semibold text-muted-foreground">
                {labels.lastName}
              </dt>
              <dd className="mt-1 font-bold text-foreground">
                {currentLastName || "-"}
              </dd>
            </div>
            <div className="rounded-2xl bg-muted/60 p-4 sm:col-span-2">
              <dt className="text-xs font-semibold text-muted-foreground">
                {labels.phoneNumber}
              </dt>
              <dd className="mt-1 font-bold text-foreground" dir="ltr">
                {phone}
              </dd>
            </div>
          </dl>
        ) : (
          <form
            action={handleNameSubmit}
            className="mt-5 grid gap-4 sm:grid-cols-2"
          >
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
              <div
                dir="ltr"
                className="cursor-not-allowed rounded-xl border border-border bg-muted/60 px-3 py-2.5 text-muted-foreground"
              >
                {phone}
              </div>
            </div>
            <div className="flex items-center gap-3 sm:col-span-2">
              <button
                type="submit"
                disabled={isNamePending}
                className="inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-brand-hover disabled:pointer-events-none disabled:opacity-50"
              >
                <Check className="h-4 w-4" />
                {labels.saveChanges}
              </button>
              {nameError && (
                <p className="text-sm font-semibold text-destructive">
                  {nameError}
                </p>
              )}
            </div>
          </form>
        )}
        {nameMessage && (
          <p className="mt-4 text-sm font-semibold text-emerald-600">
            {nameMessage}
          </p>
        )}
      </section>

      <section className="rounded-3xl border border-border/70 bg-card p-6 shadow-sm">
        <h2 className="text-lg font-black text-foreground">
          {labels.passwordTitle}
        </h2>
        <form action={handlePasswordSubmit} className="mt-5 grid gap-4">
          <label className="grid gap-2 text-sm font-semibold text-foreground">
            {labels.currentPassword}
            <input
              name="currentPassword"
              type="password"
              autoComplete="current-password"
              className="rounded-xl border border-border bg-background px-3 py-2.5 outline-none transition-colors focus:border-brand"
            />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-2 text-sm font-semibold text-foreground">
              {labels.newPassword}
              <input
                name="newPassword"
                type="password"
                autoComplete="new-password"
                className="rounded-xl border border-border bg-background px-3 py-2.5 outline-none transition-colors focus:border-brand"
              />
            </label>
            <label className="grid gap-2 text-sm font-semibold text-foreground">
              {labels.confirmPassword}
              <input
                name="confirmPassword"
                type="password"
                autoComplete="new-password"
                className="rounded-xl border border-border bg-background px-3 py-2.5 outline-none transition-colors focus:border-brand"
              />
            </label>
          </div>
          {passwordError && (
            <p className="text-sm font-semibold text-destructive">
              {passwordError}
            </p>
          )}
          {passwordMessage && (
            <p className="text-sm font-semibold text-emerald-600">
              {passwordMessage}
            </p>
          )}
          <button
            type="submit"
            disabled={isPasswordPending}
            className="w-fit rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-brand-hover disabled:pointer-events-none disabled:opacity-50"
          >
            {labels.saveChanges}
          </button>
        </form>
      </section>
    </div>
  );
}
