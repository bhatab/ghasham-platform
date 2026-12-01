"use client";

import { useState, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export type QuestionEditorTab = { id: string; label: string; content: ReactNode };

export function QuestionEditorTabs({ tabs, overview }: { tabs: QuestionEditorTab[]; overview: string }) {
  const [active, setActive] = useState(tabs[0]?.id ?? "");
  const selectTab = (id: string) => {
    setActive(id);
    document.dispatchEvent(new CustomEvent("question-editor-tab-change"));
  };
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % tabs.length;
    if (event.key === "ArrowLeft") nextIndex = (currentIndex + tabs.length - 1) % tabs.length;
    if (nextIndex === null) return;
    event.preventDefault();
    const next = tabs[nextIndex];
    if (!next) return;
    selectTab(next.id);
    document.getElementById(`question-editor-tab-${next.id}`)?.focus();
  };

  return (
    <div className="grid gap-4">
      <p className="text-sm leading-6 text-muted-foreground">{overview}</p>
      <div role="tablist" aria-label={overview} className="flex gap-1 overflow-x-auto rounded-xl border border-border bg-muted/25 p-1">
        {tabs.map((tab, index) => (
          <button key={tab.id} id={`question-editor-tab-${tab.id}`} type="button" role="tab" aria-selected={active === tab.id} aria-controls={`question-editor-panel-${tab.id}`} tabIndex={active === tab.id ? 0 : -1} onClick={() => selectTab(tab.id)} onKeyDown={(event) => onKeyDown(event, index)} className={cn("min-h-10 shrink-0 rounded-lg px-3 text-xs font-bold transition sm:px-4", active === tab.id ? "bg-card text-brand shadow-sm" : "text-muted-foreground hover:bg-background hover:text-foreground")}>{tab.label}</button>
        ))}
      </div>
      {tabs.map((tab) => <section key={tab.id} id={`question-editor-panel-${tab.id}`} role="tabpanel" aria-labelledby={`question-editor-tab-${tab.id}`} hidden={active !== tab.id} className="min-w-0">{tab.content}</section>)}
    </div>
  );
}
