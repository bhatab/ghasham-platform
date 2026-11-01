"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, useTransition } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { completeProductTour } from "@/actions/onboarding";
import { BrandMark } from "@/components/ui/BrandMark";
import CornerConfetti from "@/components/ui/CornerConfetti";
import StableButtonContent from "@/components/ui/StableButtonContent";
import { getAddressingGender } from "@/i18n/gender";

type TourRect = { top: number; left: number; width: number; height: number };

type TourStep = {
  key: string;
  selector: string;
  title: string;
  description: string;
  mobileMenu?: "open" | "closed";
};

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

const MOBILE_MEDIA_QUERY = "(max-width: 1023px)";

function subscribeToMobileViewport(onStoreChange: () => void) {
  const media = window.matchMedia(MOBILE_MEDIA_QUERY);
  media.addEventListener("change", onStoreChange);
  return () => media.removeEventListener("change", onStoreChange);
}

function getMobileViewportSnapshot() {
  return window.matchMedia(MOBILE_MEDIA_QUERY).matches;
}

export default function ProductTour({
  firstName,
  gender,
}: {
  firstName: string | null;
  gender: string | null;
}) {
  const t = useTranslations("OnboardingTour");
  const locale = useLocale();
  const clientMounted = useSyncExternalStore(
    () => () => undefined,
    () => true,
    () => false,
  );
  const mobile = useSyncExternalStore(subscribeToMobileViewport, getMobileViewportSnapshot, () => false);
  const [dismissed, setDismissed] = useState(false);
  const mounted = clientMounted && !dismissed;
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<TourRect | null>(null);
  const [celebrating, setCelebrating] = useState(false);
  const [isPending, startTransition] = useTransition();
  const NextIcon = locale === "ar" ? ChevronLeft : ChevronRight;
  const PreviousIcon = locale === "ar" ? ChevronRight : ChevronLeft;

  const welcomeTitle = t("welcomeAddress", {
    name: firstName || t("student"),
    gender: getAddressingGender(gender),
  });

  const desktopSteps = useMemo<TourStep[]>(
    () => [
      { key: "welcome", selector: "[data-tour='brand']", title: welcomeTitle, description: t("welcomeDescription") },
      { key: "books", selector: "[data-tour='books']", title: t("booksTitle"), description: t("booksDescription") },
      { key: "lessons", selector: "[data-tour='lessons']", title: t("lessonsTitle"), description: t("lessonsDescription") },
      { key: "plans", selector: "[data-tour='plans']", title: t("plansTitle"), description: t("plansDescription") },
      { key: "tests", selector: "[data-tour='tests']", title: t("testsTitle"), description: t("testsDescription") },
      { key: "account", selector: "[data-tour='account']", title: t("accountTitle"), description: t("accountDescription") },
    ],
    [t, welcomeTitle],
  );

  const mobileSteps = useMemo<TourStep[]>(
    () => [
      { key: "welcome", selector: "[data-tour='brand']", title: welcomeTitle, description: t("welcomeDescription"), mobileMenu: "closed" },
      { key: "menu", selector: "[data-tour='mobile-menu']", title: t("mobileMenuTitle"), description: t("mobileMenuDescription"), mobileMenu: "closed" },
      { key: "books", selector: "[data-tour-mobile='books']", title: t("booksTitle"), description: t("booksDescription"), mobileMenu: "open" },
      { key: "lessons", selector: "[data-tour-mobile='lessons']", title: t("lessonsTitle"), description: t("lessonsDescription"), mobileMenu: "open" },
      { key: "plans", selector: "[data-tour-mobile='plans']", title: t("plansTitle"), description: t("plansDescription"), mobileMenu: "open" },
      { key: "tests", selector: "[data-tour-mobile='tests']", title: t("testsTitle"), description: t("testsDescription"), mobileMenu: "open" },
      { key: "account", selector: "[data-tour='account']", title: t("accountTitle"), description: t("accountDescription"), mobileMenu: "closed" },
    ],
    [t, welcomeTitle],
  );

  const steps = mobile ? mobileSteps : desktopSteps;
  const step = steps[Math.min(index, steps.length - 1)];


  const syncMobileMenu = useCallback((mode?: "open" | "closed") => {
    if (!mobile || !mode) return;
    const button = document.querySelector("[data-tour='mobile-menu']") as HTMLButtonElement | null;
    if (!button) return;
    const isOpen = button.getAttribute("aria-expanded") === "true";
    if ((mode === "open" && !isOpen) || (mode === "closed" && isOpen)) button.click();
  }, [mobile]);

  const measure = useCallback(() => {
    if (!step) return;
    const target = document.querySelector(step.selector) as HTMLElement | null;
    if (!target) {
      setRect(null);
      return;
    }
    const next = target.getBoundingClientRect();
    if (next.width < 2 || next.height < 2) {
      setRect(null);
      return;
    }
    const pad = 7;
    setRect({
      top: clamp(next.top - pad, 6, window.innerHeight - 12),
      left: clamp(next.left - pad, 6, window.innerWidth - 12),
      width: Math.min(next.width + pad * 2, window.innerWidth - 12),
      height: Math.min(next.height + pad * 2, window.innerHeight - 12),
    });
  }, [step]);

  useEffect(() => {
    if (!mounted || !step) return;
    syncMobileMenu(step.mobileMenu);

    const prepare = window.setTimeout(() => {
      setRect(null);
      const target = document.querySelector(step.selector) as HTMLElement | null;
      target?.scrollIntoView({ block: "center", inline: "center", behavior: "smooth" });
      window.setTimeout(measure, 180);
    }, mobile ? 120 : 40);

    const onMove = () => measure();
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    return () => {
      window.clearTimeout(prepare);
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
    };
  }, [mounted, mobile, step, measure, syncMobileMenu]);

  const finish = (withCelebration: boolean) => {
    startTransition(async () => {
      const result = await completeProductTour();
      if (!result.success) return;
      syncMobileMenu("closed");
      if (!withCelebration) {
        setDismissed(true);
        return;
      }
      setCelebrating(true);
      window.setTimeout(() => setDismissed(true), 1450);
    });
  };

  const next = () => {
    if (index >= steps.length - 1) finish(true);
    else setIndex((current) => current + 1);
  };

  const previous = () => setIndex((current) => Math.max(0, current - 1));

  if (!mounted || !step) return null;
  if (celebrating) return createPortal(<CornerConfetti />, document.body);

  const viewportWidth = typeof window === "undefined" ? 390 : window.innerWidth;
  const viewportHeight = typeof window === "undefined" ? 800 : window.innerHeight;
  const cardWidth = Math.min(390, viewportWidth - 24);
  const estimatedCardHeight = mobile ? 230 : 215;
  const cardLeft = rect
    ? clamp(rect.left + rect.width / 2 - cardWidth / 2, 12, viewportWidth - cardWidth - 12)
    : (viewportWidth - cardWidth) / 2;
  const cardTop = rect
    ? rect.top + rect.height + 14 + estimatedCardHeight <= viewportHeight
      ? rect.top + rect.height + 14
      : clamp(rect.top - estimatedCardHeight - 14, 12, viewportHeight - estimatedCardHeight - 12)
    : clamp(viewportHeight / 2 - estimatedCardHeight / 2, 12, viewportHeight - estimatedCardHeight - 12);

  return createPortal(
    <div className="fixed inset-0 z-[340]" role="dialog" aria-modal="true" aria-label={t("tourLabel")}>
      {rect ? (
        <div
          className="pointer-events-none fixed rounded-2xl ring-2 ring-brand/90 transition-all duration-300"
          style={{
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
            boxShadow: "0 0 0 9999px rgba(2, 6, 23, 0.64)",
          }}
        />
      ) : (
        <div className="pointer-events-none fixed inset-0 bg-slate-950/65" />
      )}

      <div
        className="pointer-events-auto fixed rounded-3xl border border-border/80 bg-card p-5 text-card-foreground shadow-2xl transition-[top,left] duration-300 sm:p-6"
        style={{ width: cardWidth, top: cardTop, left: cardLeft }}
      >
        <div className="flex items-start justify-between gap-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-brand/10 text-brand">
            <BrandMark className="h-6 w-auto" />
          </span>
          <button
            type="button"
            onClick={() => finish(false)}
            disabled={isPending}
            className="grid size-9 place-items-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
            aria-label={t("skip")}
            title={t("skip")}
          >
            <X className="size-4" />
          </button>
        </div>

        <h2 className="mt-4 text-xl font-black">{step.title}</h2>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">{step.description}</p>

        <div className="mt-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            {steps.map((item, itemIndex) => (
              <span
                key={item.key}
                className={`h-1.5 rounded-full transition-all ${itemIndex === index ? "w-6 bg-brand" : "w-1.5 bg-muted"}`}
              />
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            {index > 0 && (
              <button
                type="button"
                onClick={previous}
                disabled={isPending}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-bold text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
              >
                <PreviousIcon className="size-4" />
                <span>{t("previous")}</span>
              </button>
            )}
            <button
              type="button"
              onClick={next}
              disabled={isPending}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand px-4 text-sm font-black text-white hover:bg-brand-hover disabled:pointer-events-none disabled:opacity-60"
            >
              <StableButtonContent loading={isPending}>
                <span>{index === steps.length - 1 ? t("finish") : t("next")}</span>
                <NextIcon className="size-4" />
              </StableButtonContent>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
