"use client";

import { Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";

import QuestionSearchCard from "@/components/tools/QuestionSearchCard";

type Result = Parameters<typeof QuestionSearchCard>[0]["question"];

export default function QuestionSearchClient() {
  const t = useTranslations("Tools.questionSearch");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const requestId = useRef(0);

  useEffect(() => {
    const clean = query.trim();
    const searchable = clean.length >= 2 || /[0-9٠-٩۰-۹√+\-*/=^]/.test(clean);
    if (!searchable) return;
    const id = ++requestId.current;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const response = await fetch(`/api/tools/question-search?q=${encodeURIComponent(clean)}`, { cache: "no-store", signal: controller.signal });
        const payload = (await response.json().catch(() => ({}))) as { results?: Result[] };
        if (id !== requestId.current) return;
        setResults(response.ok && Array.isArray(payload.results) ? payload.results : []);
        setSearched(true);
      } catch (error) {
        if ((error as Error).name !== "AbortError" && id === requestId.current) {
          setResults([]);
          setSearched(true);
        }
      } finally {
        if (id === requestId.current) setLoading(false);
      }
    }, 320);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [query]);

  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      <div className="border-b border-border p-4 sm:p-5">
        <label className="relative block">
          <Search className="absolute end-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
          <input value={query} onChange={(event) => {
            const next = event.target.value.slice(0, 600);
            setQuery(next);
            const clean = next.trim();
            if (!(clean.length >= 2 || /[0-9٠-٩۰-۹√+\-*/=^]/.test(clean))) {
              requestId.current += 1;
              setResults([]);
              setSearched(false);
              setLoading(false);
            }
          }} autoFocus placeholder={t("placeholder")} className="h-12 w-full rounded-xl border border-border bg-background pe-12 ps-4 text-sm font-bold outline-none transition focus:border-brand" />
        </label>
      </div>
      <div className="p-4 sm:p-5">
        {loading ? (
          <div className="grid gap-3">{Array.from({ length: 3 }).map((_, index) => <div key={index} className="h-48 animate-pulse rounded-2xl bg-muted/60" />)}</div>
        ) : results.length ? (
          <div className="grid gap-3">{results.map((question) => <QuestionSearchCard key={question.id} question={question} />)}</div>
        ) : searched ? (
          <div className="grid min-h-44 place-items-center text-center text-sm font-bold text-muted-foreground">{t("empty")}</div>
        ) : (
          <div className="grid min-h-44 place-items-center text-center text-sm font-bold text-muted-foreground">{t("start")}</div>
        )}
      </div>
    </section>
  );
}
