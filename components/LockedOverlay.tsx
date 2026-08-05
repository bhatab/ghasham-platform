import Link from "next/link";
import { LockKeyhole } from "lucide-react";
import { getTranslations } from "next-intl/server";

interface LockedOverlayProps {
  translationKey?: string;
}

export async function LockedOverlay() {
  const t = await getTranslations("LockedOverlay");

  return (
    <div className="relative overflow-hidden rounded-3xl border border-border/70 bg-card p-6 shadow-xl shadow-black/5 dark:shadow-black/20">
      <div className="absolute inset-0 select-none pointer-events-none">
        <div className="grid h-full gap-4 p-6 opacity-60 blur-[4px] sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="flex min-h-[160px] flex-col justify-between rounded-2xl border border-border/70 bg-background/50 p-5"
            >
              <div>
                <div className="mb-4 h-10 w-10 rounded-xl bg-brand/10" />
                <div className="h-4 w-28 rounded-full bg-foreground/15" />
                <div className="mt-3 h-3 w-20 rounded-full bg-foreground/10" />
              </div>
              <div className="h-9 rounded-lg bg-brand/20" />
            </div>
          ))}
        </div>
        <div className="absolute inset-0 bg-background/80 backdrop-blur-sm" />
      </div>

      <div className="relative z-10 mx-auto flex min-h-[320px] max-w-xl flex-col items-center justify-center py-8 text-center">
        <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand text-white shadow-lg shadow-brand/20">
          <LockKeyhole className="h-7 w-7" />
        </div>
        <p className="text-sm font-black text-brand">{t("expandAccess")}</p>
        <h2 className="mt-3 text-2xl font-black leading-tight text-foreground sm:text-3xl">
          {t("subscriptionAccess")}
        </h2>
        <p className="mt-4 text-sm leading-7 text-muted-foreground sm:text-base">
          {t("subscriptionDescription")}
        </p>
        <p className="mt-6 text-sm font-semibold text-muted-foreground">
          {t("alreadySubscribed")}{" "}
          <Link
            href="/login"
            className="font-black text-brand underline-offset-4 hover:underline"
          >
            {t("loginFromHere")}
          </Link>
        </p>
      </div>
    </div>
  );
}
