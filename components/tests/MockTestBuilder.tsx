"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ClipboardCheck, Clock3, FileText, Hash, History, Laptop, PencilLine, Shuffle } from "lucide-react";
import { useTranslations } from "next-intl";

import StableButtonContent from "@/components/ui/StableButtonContent";
import { useToast } from "@/components/ui/Toast";
import { BuilderShell } from "@/features/test-prep/components/builder/BuilderShell";
import { StepHeader } from "@/features/test-prep/components/builder/LessonPicker";
import { MOCK_TEST_DURATION_MINUTES, MOCK_TEST_QUESTION_COUNT, MOCK_TEST_SECTION_COUNT, MOCK_TEST_SECTION_MINUTES } from "@/features/test-prep/model/mock-test-contract";
import type { PreviousTrainingTest } from "@/features/test-prep/types";
import { cn } from "@/lib/utils";
import { closePreparedPaperDownloadTab, preparePaperDownloadTab, usePaperPdfDownload } from "@/components/tests/usePaperPdfDownload";

const ExcludePreviousTestsModal = dynamic(() => import("@/components/tests/ExcludePreviousTestsModal"), {
  ssr: false,
  loading: () => null,
});

type Delivery = "electronic" | "paper";

export default function MockTestBuilder({
  previousTests,
  defaultTitles,
  sourceConfigured,
}: {
  previousTests: PreviousTrainingTest[];
  defaultTitles: { paper: string; electronic: string };
  sourceConfigured: boolean;
}) {
  const t = useTranslations("TestPrep");
  const copyT = useTranslations("TestPrep.ui.mockBuilder");
  const builderT = useTranslations("TestPrep.ui.builder");
  const router = useRouter();
  const toast = useToast();
  const downloadPaperPdf = usePaperPdfDownload();

  const [delivery, setDelivery] = useState<Delivery>("electronic");
  const [testTitle, setTestTitle] = useState("");
  const [shuffleChoices, setShuffleChoices] = useState(false);
  const [excludedTestIds, setExcludedTestIds] = useState<string[]>([]);
  const [excludeModalOpen, setExcludeModalOpen] = useState(false);
  const [creating, setCreating] = useState(false);

  const canCreate = sourceConfigured;
  const placeholder = defaultTitles[delivery];
  const visiblePreviousTests = previousTests.filter((test) => !test.deliveryMode || test.deliveryMode === delivery);

  const createTest = async () => {
    if (!canCreate || creating) return;
    const paperDownloadTab = delivery === "paper" ? preparePaperDownloadTab() : null;
    setCreating(true);
    try {
      const response = await fetch("/api/tests/mock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deliveryMode: delivery,
          ...(testTitle.trim() ? { title: testTitle.trim() } : {}),
          shuffleChoices,
          excludeTestIds: excludedTestIds,
        }),
      });
      const payload = (await response.json().catch(() => ({}))) as { id?: string; href?: string; error?: string };
      if (!response.ok || !payload.id) {
        if (paperDownloadTab) closePreparedPaperDownloadTab(paperDownloadTab);
        if (payload.error === "MOCK_SOURCE_NOT_CONFIGURED") toast.warning(copyT("sourceMissingTitle"), copyT("sourceMissingBody"));
        else if (payload.error === "MOCK_SOURCE_INSUFFICIENT_QUESTIONS") toast.warning(copyT("notEnoughTitle"), copyT("notEnoughBody"));
        else toast.error(copyT("createError"));
        return;
      }

      if (delivery === "paper") {
        downloadPaperPdf(payload.id, paperDownloadTab);
        router.push("/tests/mock");
        router.refresh();
      } else {
        router.push(payload.href || `/tests/run/${payload.id}`);
      }
    } catch {
      if (paperDownloadTab) closePreparedPaperDownloadTab(paperDownloadTab);
      toast.error(copyT("createError"));
    } finally {
      setCreating(false);
    }
  };

  return (
    <BuilderShell title={t("builder.mockTitle")} backHref="/tests/mock" backLabel={copyT("back")}>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="grid gap-5">
          <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
            <StepHeader number={1} title={t("steps.delivery")} />
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                aria-pressed={delivery === "electronic"}
                onClick={() => setDelivery("electronic")}
                className={cn(
                  "flex min-h-14 w-full items-center gap-3 rounded-xl border px-4 py-3 text-start text-sm font-black transition",
                  delivery === "electronic" ? "border-brand bg-brand/5 text-brand ring-1 ring-brand/15" : "border-border bg-background text-foreground hover:border-brand/25 hover:bg-muted/30",
                )}
              >
                <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg", delivery === "electronic" ? "bg-brand text-white" : "bg-muted text-muted-foreground")}><Laptop className="size-4" /></span>
                <span>{t("electronic")}</span>
              </button>
              <button
                type="button"
                aria-pressed={delivery === "paper"}
                onClick={() => setDelivery("paper")}
                className={cn(
                  "flex min-h-14 w-full items-center gap-3 rounded-xl border px-4 py-3 text-start text-sm font-black transition",
                  delivery === "paper" ? "border-brand bg-brand/5 text-brand ring-1 ring-brand/15" : "border-border bg-background text-foreground hover:border-brand/25 hover:bg-muted/30",
                )}
              >
                <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg", delivery === "paper" ? "bg-brand text-white" : "bg-muted text-muted-foreground")}><FileText className="size-4" /></span>
                <span>{t("paper")}</span>
              </button>
            </div>
          </section>

          <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
            <StepHeader number={2} title={t("steps.settings")} />
            <div className="grid gap-4 lg:grid-cols-2">
              <label className="grid gap-2 text-sm font-black text-foreground lg:col-span-2">
                <span className="flex items-center gap-2"><PencilLine className="size-4 text-brand" />{t("settings.testName")}</span>
                <input
                  value={testTitle}
                  onChange={(event) => setTestTitle(event.target.value)}
                  placeholder={placeholder}
                  maxLength={180}
                  className="h-11 rounded-xl border border-border bg-background px-3 text-sm font-bold outline-none transition placeholder:text-muted-foreground focus:border-brand"
                />
              </label>

              <div className="rounded-xl border border-border bg-background p-4">
                <span className="flex items-center gap-2 text-xs font-bold text-muted-foreground"><Hash className="size-4 text-brand" />{copyT("questionCount")}</span>
                <p className="mt-1 text-lg font-black text-foreground">{MOCK_TEST_QUESTION_COUNT} {builderT("questions")}</p>
              </div>

              <div className="rounded-xl border border-border bg-background p-4">
                <span className="flex items-center gap-2 text-xs font-bold text-muted-foreground"><Clock3 className="size-4 text-brand" />{copyT("duration")}</span>
                <p className="mt-1 text-lg font-black text-foreground">{MOCK_TEST_DURATION_MINUTES} {builderT("minute")}</p>
                {delivery === "electronic" && <p className="mt-1 text-[11px] font-semibold text-muted-foreground">{MOCK_TEST_SECTION_COUNT} × {MOCK_TEST_SECTION_MINUTES} {builderT("minute")}</p>}
              </div>

              <button
                type="button"
                aria-pressed={shuffleChoices}
                onClick={() => setShuffleChoices((value) => !value)}
                className={cn(
                  "flex min-h-11 items-center justify-center gap-2 rounded-xl border px-4 text-center text-sm font-black transition lg:col-span-2",
                  shuffleChoices ? "border-brand bg-brand/5 text-brand ring-1 ring-brand/15" : "border-border bg-background text-foreground hover:border-brand/25 hover:bg-muted/30",
                )}
              >
                <Shuffle className="size-4 text-brand" />
                <span>{t("settings.shuffleChoices")}</span>
              </button>

              <button
                type="button"
                onClick={() => setExcludeModalOpen(true)}
                className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border border-dashed border-brand/30 bg-background px-4 text-start transition hover:border-brand/50 hover:bg-brand/[0.04] lg:col-span-2"
              >
                <span className="flex items-center gap-2 text-sm font-black text-foreground"><History className="size-4 text-brand" />{copyT("exclude")}</span>
                <span className={cn("rounded-lg px-2.5 py-1 text-[11px] font-black", excludedTestIds.length ? "bg-brand/10 text-brand" : "bg-muted text-muted-foreground")}>
                  {excludedTestIds.length ? `${excludedTestIds.length} ${builderT("selected")}` : builderT("choose")}
                </span>
              </button>

              {!sourceConfigured && (
                <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-4 text-sm font-bold leading-6 text-amber-800 dark:text-amber-300 lg:col-span-2">
                  <p className="font-black">{copyT("sourceMissingTitle")}</p>
                  <p className="mt-1 text-xs">{copyT("sourceMissingBody")}</p>
                </div>
              )}
            </div>
          </section>
        </div>

        <aside className="h-max rounded-2xl border border-border bg-card p-5 shadow-sm xl:sticky xl:top-24">
          <div className="flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-lg bg-brand/10 text-brand"><ClipboardCheck className="size-4" /></span>
            <h2 className="text-base font-black text-foreground">{t("selectionSummary")}</h2>
          </div>
          <div className="mt-4 grid gap-3">
            <div className="rounded-xl bg-muted/30 p-4"><p className="text-xs font-bold text-muted-foreground">{t("summary.delivery")}</p><p className="mt-1 text-sm font-black text-foreground">{delivery === "paper" ? t("paper") : t("electronic")}</p></div>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-muted/30 p-3"><p className="text-[10px] font-bold text-muted-foreground">{builderT("questions")}</p><p className="mt-1 text-sm font-black text-foreground">{MOCK_TEST_QUESTION_COUNT}</p></div>
              <div className="rounded-xl bg-muted/30 p-3"><p className="text-[10px] font-bold text-muted-foreground">{builderT("time")}</p><p className="mt-1 text-sm font-black text-foreground">{MOCK_TEST_DURATION_MINUTES} {builderT("minute")}</p></div>
            </div>
          </div>
          <button
            type="button"
            disabled={!canCreate || creating}
            onClick={() => void createTest()}
            className="mt-4 inline-flex w-full items-center justify-center rounded-xl bg-brand px-4 py-2.5 text-sm font-black text-white transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            <StableButtonContent loading={creating}>{delivery === "paper" ? builderT("createPaper") : t("startTestButton")}</StableButtonContent>
          </button>
        </aside>
      </div>

      <ExcludePreviousTestsModal
        open={excludeModalOpen}
        tests={visiblePreviousTests}
        selectedIds={excludedTestIds}
        onChange={setExcludedTestIds}
        onClose={() => setExcludeModalOpen(false)}
      />
    </BuilderShell>
  );
}
