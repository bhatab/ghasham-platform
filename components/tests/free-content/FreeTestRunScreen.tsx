"use client";

import Link from "next/link";
import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import FreeTestRunner from "@/components/tests/FreeTestRunner";
import { freeTestSessionKey, isFreeTestSession } from "@/features/free-content/session";
import type { FreeTestSession } from "@/features/free-content/types";

export default function FreeTestRunScreen({
  sourceId,
  mode,
  authenticated,
  aiAssistantNames,
}: {
  sourceId: string;
  mode: "training" | "mock";
  authenticated: boolean;
  aiAssistantNames: { ar: string; en: string };
}) {
  const router = useRouter();
  const t = useTranslations("FreeContent.tests");
  const [session, setSession] = useState<FreeTestSession | null | undefined>(undefined);
  const key = freeTestSessionKey(sourceId, mode);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const raw = sessionStorage.getItem(key);
        if (!raw) return setSession(null);
        const parsed = JSON.parse(raw) as unknown;
        setSession(isFreeTestSession(parsed, sourceId, mode) ? parsed : null);
      } catch {
        setSession(null);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [key, mode, sourceId]);

  if (session === undefined) {
    return <main className="grid min-h-dvh place-items-center bg-muted/20 p-6"><div className="flex items-center gap-2 text-sm font-black text-muted-foreground"><Loader2 className="size-5 animate-spin" />{t("loadingSession")}</div></main>;
  }

  if (!session) {
    return (
      <main className="grid min-h-dvh place-items-center bg-muted/20 p-6">
        <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-center shadow-sm">
          <h1 className="text-xl font-black">{t("sessionExpiredTitle")}</h1>
          <p className="mt-2 text-sm font-bold leading-7 text-muted-foreground">{t("sessionExpiredBody")}</p>
          <Link href={`/free-content/tests/${encodeURIComponent(sourceId)}/${mode}`} className="mt-5 inline-flex h-10 items-center justify-center rounded-xl bg-brand px-5 text-sm font-black text-white hover:bg-brand-hover">{t("returnToSetup")}</Link>
        </div>
      </main>
    );
  }

  const clearAndGo = (href: string) => {
    sessionStorage.removeItem(key);
    router.replace(href);
  };

  return (
    <FreeTestRunner
      sourceId={sourceId}
      title={session.title}
      mode={mode}
      questions={session.questions}
      authenticated={authenticated}
      aiAssistantNames={aiAssistantNames}
      revealMode={session.revealMode}
      durationSeconds={session.durationSeconds}
      onRestart={() => clearAndGo(`/free-content/tests/${encodeURIComponent(sourceId)}/${mode}`)}
      onExit={() => clearAndGo("/free-content")}
    />
  );
}
