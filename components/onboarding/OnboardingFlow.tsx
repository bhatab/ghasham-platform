"use client";

import { useState, useTransition, type ReactNode } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { CalendarDays, ChevronLeft, ChevronRight, Clock3, Lock, Mars, Sparkles, Venus } from "lucide-react";

import {
  completeOnboarding,
  saveOnboardingAvatar,
  saveOnboardingIdentity,
  setOnboardingProgress,
} from "@/actions/onboarding";
import AvatarCustomizer, { type AvatarCustomizerLabels } from "@/components/avatar/AvatarCustomizer";
import StableButtonContent from "@/components/ui/StableButtonContent";
import { useToast } from "@/components/ui/Toast";

type CourseSetup = {
  activationId: string;
  displayName: string;
  examScheduleIsApproximate: boolean;
  periodOneApproxDate: string | null;
  periodOneWindowStart: string | null;
  periodOneWindowEnd: string | null;
  periodOneExamDate: string | null;
  periodTwoApproxDate: string | null;
  periodTwoWindowStart: string | null;
  periodTwoWindowEnd: string | null;
  periodTwoExamDate: string | null;
};

function dateInsideRange(value: string | null, start: string | null, end: string | null) {
  return Boolean(value && start && end && value >= start && value <= end);
}

function TopActionButton({ onClick, children, primary = false, disabled = false }: { onClick: () => void; children: ReactNode; primary?: boolean; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-black transition-all disabled:pointer-events-none disabled:opacity-50 ${
        primary ? "bg-brand text-white hover:bg-brand-hover" : "text-muted-foreground hover:bg-muted hover:text-foreground"
      }`}
    >
      {children}
    </button>
  );
}

export default function OnboardingFlow({
  initialFirstName,
  initialLastName,
  initialGender,
  initialAvatar,
  initialStep,
  courses,
}: {
  initialFirstName: string;
  initialLastName: string;
  initialGender: string | null;
  initialAvatar: string | null;
  initialStep: number;
  courses: CourseSetup[];
}) {
  const t = useTranslations("Onboarding");
  const profileT = useTranslations("Profile");
  const locale = useLocale();
  const router = useRouter();
  const toast = useToast();
  const [step, setStep] = useState<1 | 2 | 3>(() => Math.min(3, Math.max(1, initialStep + 1)) as 1 | 2 | 3);
  const [firstName, setFirstName] = useState(initialFirstName);
  const [lastName, setLastName] = useState(initialLastName);
  const [gender, setGender] = useState<string | null>(initialGender);
  const [avatar, setAvatar] = useState<string | null>(initialAvatar);
  const [avatarDraft, setAvatarDraft] = useState<string | null>(initialAvatar);
  const [examDates, setExamDates] = useState(() => Object.fromEntries(courses.map((course) => [course.activationId, {
    periodOne: !course.examScheduleIsApproximate && dateInsideRange(course.periodOneExamDate, course.periodOneWindowStart, course.periodOneWindowEnd) ? course.periodOneExamDate || "" : "",
    periodTwo: !course.examScheduleIsApproximate && dateInsideRange(course.periodTwoExamDate, course.periodTwoWindowStart, course.periodTwoWindowEnd) ? course.periodTwoExamDate || "" : "",
  }])) as Record<string, { periodOne: string; periodTwo: string }>);
  const [isPending, startTransition] = useTransition();

  const NextIcon = locale === "ar" ? ChevronLeft : ChevronRight;
  const PreviousIcon = locale === "ar" ? ChevronRight : ChevronLeft;

  const avatarLabels: AvatarCustomizerLabels = {
    title: profileT("changeAvatar"),
    skin: profileT("avatarSkin"),
    hair: profileT("avatarHair"),
    headHair: profileT("avatarHeadHair"),
    hairColor: profileT("avatarHairColor"),
    headwearColor: profileT("avatarHeadwearColor"),
    faceFeatures: profileT("avatarFaceFeatures"),
    appearance: profileT("avatarAppearance"),
    eyes: profileT("avatarEyes"),
    eyebrows: profileT("avatarEyebrows"),
    mouth: profileT("avatarMouth"),
    facialHair: profileT("avatarFacialHair"),
    accessories: profileT("avatarAccessory"),
    clothes: profileT("avatarOutfit"),
    clothesColor: profileT("avatarOutfitColor"),
    background: profileT("avatarBackground"),
    randomize: profileT("randomizeAvatar"),
    save: t("avatarContinue"),
    cancel: t("skip"),
  };

  const submitIdentity = (skipGender = false) => {
    startTransition(async () => {
      const result = await saveOnboardingIdentity({
        firstName,
        lastName,
        gender: skipGender ? null : gender,
      });
      if (!result.success) {
        toast.error(t("couldNotContinue"), result.error === "NAME_REQUIRED" ? t("nameRequired") : t("tryAgain"));
        return;
      }
      if (skipGender) setGender(null);
      setStep(2);
    });
  };

  const saveAvatar = (nextAvatar: string) => {
    startTransition(async () => {
      const result = await saveOnboardingAvatar(nextAvatar);
      if (!result.success) {
        toast.error(t("couldNotContinue"), t("tryAgain"));
        return;
      }
      setAvatar(nextAvatar);
      setStep(3);
    });
  };

  const skipAvatar = () => {
    startTransition(async () => {
      const result = await saveOnboardingAvatar(avatar);
      if (!result.success) {
        toast.error(t("couldNotContinue"), t("tryAgain"));
        return;
      }
      setStep(3);
    });
  };

  const finish = (saveDates: boolean) => {
    startTransition(async () => {
      const payload = saveDates ? courses.map((course) => ({
        activationId: course.activationId,
        periodOne: examDates[course.activationId]?.periodOne || null,
        periodTwo: examDates[course.activationId]?.periodTwo || null,
      })) : [];
      const result = await completeOnboarding({ examDates: payload });
      if (!result.success) {
        toast.error(t("couldNotContinue"), result.error === "DATE_OUT_OF_RANGE" ? t("dateOutsideRange") : t("tryAgain"));
        return;
      }
      router.replace("/");
      router.refresh();
    });
  };

  const goBack = (target: 1 | 2) => {
    startTransition(async () => {
      if (step === 2 && target === 1) {
        const nextAvatar = avatarDraft || avatar;
        const saved = await saveOnboardingAvatar(nextAvatar);
        if (!saved.success) {
          toast.error(t("couldNotContinue"), t("tryAgain"));
          return;
        }
        setAvatar(nextAvatar);
      }

      const persistedStep: 0 | 1 = target === 1 ? 0 : 1;
      const progressResult = await setOnboardingProgress(persistedStep);
      if (!progressResult.success) {
        toast.error(t("couldNotContinue"), t("tryAgain"));
        return;
      }
      setStep(target);
    });
  };

  const continueFromAvatar = () => {
    const nextAvatar = avatarDraft || avatar;
    startTransition(async () => {
      const result = await saveOnboardingAvatar(nextAvatar);
      if (!result.success) {
        toast.error(t("couldNotContinue"), t("tryAgain"));
        return;
      }
      setAvatar(nextAvatar);
      setStep(3);
    });
  };

  const journeyStep = step + 1;
  const progress = (step / 4) * 100;

  return (
    <main className="relative min-h-screen bg-background px-4 py-5 text-foreground sm:px-6 sm:py-8">
      <div className="relative z-10 mx-auto w-full max-w-6xl">
        <header className="mb-5 flex items-center justify-between gap-4">
          <Image
            src="https://ghasham1.cc/assets/logo-Chx_waP3.avif"
            alt={t("logoAlt")}
            width={126}
            height={52}
            className="h-10 w-auto object-contain"
            priority
          />
          <div className="flex min-w-0 flex-1 items-center gap-3 sm:max-w-md">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-brand transition-[width] duration-500" style={{ width: `${progress}%` }} />
            </div>
            <span className="shrink-0 text-xs font-black text-muted-foreground">{journeyStep}/4</span>
          </div>
        </header>

        <section key={step} className="animate-onboarding-step-in overflow-hidden rounded-[2rem] border border-border/70 bg-card shadow-sm">
          {step === 1 && (
            <div className="min-h-[560px] p-6 sm:p-9 lg:p-12">
                <div className="mb-7 flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-black text-brand">{t("stepOne")}</p>
                    <h1 className="mt-1 text-2xl font-black sm:text-3xl">{t("identityTitle", { name: firstName || t("student") })}</h1>
                  </div>
                  <div className="flex items-center gap-1">
                    <TopActionButton onClick={() => submitIdentity(true)} disabled={isPending}>{t("skip")}</TopActionButton>
                    <TopActionButton onClick={() => submitIdentity(false)} primary disabled={isPending}>
                      <StableButtonContent loading={isPending}><span>{t("next")}</span><NextIcon className="size-4" /></StableButtonContent>
                    </TopActionButton>
                  </div>
                </div>

                <form id="identity-form" onSubmit={(event) => { event.preventDefault(); submitIdentity(false); }} className="grid gap-6">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="grid gap-2 text-sm font-bold">
                      {t("firstName")}
                      <input value={firstName} onChange={(event) => setFirstName(event.target.value)} maxLength={80} required className="h-12 rounded-2xl border border-border bg-background px-4 outline-none transition focus:border-brand focus:ring-3 focus:ring-brand/15" />
                    </label>
                    <label className="grid gap-2 text-sm font-bold">
                      {t("lastName")}
                      <input value={lastName} onChange={(event) => setLastName(event.target.value)} maxLength={80} required className="h-12 rounded-2xl border border-border bg-background px-4 outline-none transition focus:border-brand focus:ring-3 focus:ring-brand/15" />
                    </label>
                  </div>

                  <div>
                    <p className="mb-3 text-sm font-black">{t("genderQuestion")}</p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <button type="button" onClick={() => setGender("male")} aria-pressed={gender === "male"} className="onboarding-choice-card group" data-selected={gender === "male" ? "true" : "false"}>
                        <span className="grid size-11 place-items-center rounded-2xl bg-brand/10 text-brand transition-transform group-hover:scale-105"><Mars className="size-5" /></span>
                        <span className="font-black">{t("male")}</span>
                      </button>
                      <button type="button" onClick={() => setGender("female")} aria-pressed={gender === "female"} className="onboarding-choice-card group" data-selected={gender === "female" ? "true" : "false"}>
                        <span className="grid size-11 place-items-center rounded-2xl bg-fuchsia-500/10 text-fuchsia-600 transition-transform group-hover:scale-105"><Venus className="size-5" /></span>
                        <span className="font-black">{t("female")}</span>
                      </button>
                    </div>
                    <p className="mt-3 text-xs text-muted-foreground">{t("genderOptional")}</p>
                  </div>
                </form>
            </div>
          )}

          {step === 2 && (
            <div className="p-5 sm:p-8">
              <div className="mb-5 flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-black text-brand">{t("stepTwo")}</p>
                  <h1 className="mt-1 text-2xl font-black">{t("avatarTitle")}</h1>
                </div>
                <div className="flex items-center gap-1">
                  <TopActionButton onClick={() => goBack(1)} disabled={isPending}>
                    <PreviousIcon className="size-4" />
                    <span>{t("previous")}</span>
                  </TopActionButton>
                  <TopActionButton onClick={skipAvatar} disabled={isPending}>{t("skip")}</TopActionButton>
                  <TopActionButton onClick={continueFromAvatar} primary disabled={isPending}>
                    <StableButtonContent loading={isPending}><span>{t("next")}</span><NextIcon className="size-4" /></StableButtonContent>
                  </TopActionButton>
                </div>
              </div>
              <AvatarCustomizer
                initialAvatar={avatar}
                labels={avatarLabels}
                saving={isPending}
                onSave={saveAvatar}
                onCancel={skipAvatar}
                onDraftChange={setAvatarDraft}
                showActions={false}
              />
            </div>
          )}

          {step === 3 && (
            <div className="p-6 sm:p-9 lg:p-10">
              <div className="mb-7 flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-black text-brand">{t("stepThree")}</p>
                  <h1 className="mt-1 text-2xl font-black sm:text-3xl">{t("scheduleTitle")}</h1>
                </div>
                <div className="flex items-center gap-1">
                  <TopActionButton onClick={() => goBack(2)} disabled={isPending}>
                    <PreviousIcon className="size-4" />
                    <span>{t("previous")}</span>
                  </TopActionButton>
                  <TopActionButton onClick={() => finish(false)} disabled={isPending}>{t("skip")}</TopActionButton>
                  <TopActionButton onClick={() => finish(true)} primary disabled={isPending}>
                    <StableButtonContent loading={isPending}>{t("finish")}</StableButtonContent>
                  </TopActionButton>
                </div>
              </div>

              <div className="grid gap-5">
                {courses.map((course) => (
                  <section key={course.activationId} className="rounded-3xl border border-border/70 bg-background/70 p-5 sm:p-6">
                    <div className="mb-5 flex items-center gap-3">
                      <span className="grid size-11 place-items-center rounded-2xl bg-brand/10 text-brand"><CalendarDays className="size-5" /></span>
                      <h2 className="font-black">{course.displayName}</h2>
                    </div>
                    <div className="grid gap-4 md:grid-cols-2">
                      {([
                        ["periodOne", t("periodOne"), course.periodOneApproxDate, course.periodOneWindowStart, course.periodOneWindowEnd],
                        ["periodTwo", t("periodTwo"), course.periodTwoApproxDate, course.periodTwoWindowStart, course.periodTwoWindowEnd],
                      ] as const).map(([key, label, approx, windowStart, windowEnd]) => {
                        const editable = !course.examScheduleIsApproximate && Boolean(windowStart && windowEnd);
                        const value = course.examScheduleIsApproximate ? approx || "" : examDates[course.activationId]?.[key] || "";
                        return (
                          <label key={key} className="grid gap-2 rounded-2xl border border-border/60 bg-card p-4 text-sm font-bold">
                            <span className="flex items-center justify-between gap-2">
                              <span>{label}</span>
                              {course.examScheduleIsApproximate && <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-1 text-[10px] font-black text-amber-700 dark:text-amber-400"><Clock3 className="size-3" />{t("approximate")}</span>}
                            </span>
                            <div className="relative">
                              <input
                                type="date"
                                disabled={!editable}
                                min={editable ? windowStart || undefined : undefined}
                                max={editable ? windowEnd || undefined : undefined}
                                value={value}
                                onChange={(event) => setExamDates((current) => ({
                                  ...current,
                                  [course.activationId]: {
                                    ...current[course.activationId],
                                    [key]: event.target.value,
                                  },
                                }))}
                                className="h-12 w-full rounded-xl border border-border bg-background px-3 pe-10 outline-none transition focus:border-brand focus:ring-3 focus:ring-brand/15 disabled:cursor-not-allowed disabled:bg-muted/50 disabled:text-muted-foreground"
                              />
                              {!editable && <Lock className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />}
                            </div>
                            <span className="text-[11px] font-medium leading-5 text-muted-foreground">
                              {course.examScheduleIsApproximate
                                ? (approx ? t("approximateHint") : t("dateNotSet"))
                                : editable
                                  ? t("officialRangeHint", { from: windowStart || "", to: windowEnd || "" })
                                  : t("officialRangeNotSet")}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </section>
                ))}

                {courses.length === 0 && (
                  <div className="rounded-3xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">{t("noActiveContent")}</div>
                )}

                <section className="rounded-3xl border border-dashed border-brand/25 bg-brand/[0.035] p-5 sm:p-6">
                  <div className="flex items-center gap-3">
                    <span className="grid size-11 place-items-center rounded-2xl bg-brand/10 text-brand"><Sparkles className="size-5" /></span>
                    <div>
                      <h2 className="font-black">{t("plansTitle")}</h2>
                      <p className="mt-1 text-xs text-muted-foreground">{t("plansComingSoon")}</p>
                    </div>
                  </div>
                </section>

                <button
                  type="button"
                  onClick={() => finish(true)}
                  disabled={isPending}
                  className="mt-1 inline-flex h-12 items-center justify-center rounded-2xl bg-brand px-6 text-sm font-black text-white transition-all hover:-translate-y-0.5 hover:bg-brand-hover disabled:pointer-events-none disabled:opacity-60"
                >
                  <StableButtonContent loading={isPending} loaderClassName="h-6 w-auto">{t("finish")}</StableButtonContent>
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
