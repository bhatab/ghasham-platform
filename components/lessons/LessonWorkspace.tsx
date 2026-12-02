"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";

import { LessonBookViewer } from "@/components/lessons/LessonBookViewer";

type BookView = { id: string; title: string; url: string; startPage: number | null; endPage: number | null } | null;
const LessonWorkspaceContext = createContext<{ openBook: () => void }>({ openBook: () => undefined });

export function useLessonWorkspace() {
  return useContext(LessonWorkspaceContext);
}

export function LessonWorkspace({
  player,
  sidebar,
  questions,
  book,
}: {
  player: ReactNode;
  sidebar: ReactNode;
  questions: ReactNode;
  book: BookView;
}) {
  const t = useTranslations("Lessons");
  const [bookOpen, setBookOpen] = useState(false);
  const context = { openBook: () => { if (book) setBookOpen(true); } };

  return <LessonWorkspaceContext.Provider value={context}>
    {bookOpen && book ? <div className="fixed inset-0 z-[120] flex animate-in fade-in-0 duration-200 flex-col bg-background">
      <div className="grid min-h-0 flex-1 animate-in zoom-in-95 duration-200 grid-cols-1 lg:grid-cols-2">
        <div className="order-1 min-h-0 overflow-y-auto p-2 sm:p-4">{player}</div>
        <div className="order-2 min-h-[45dvh] min-w-0 overflow-hidden border-t border-border lg:min-h-0 lg:border-l lg:border-t-0">
          <LessonBookViewer bookId={book.id} title={book.title} url={book.url} startPage={book.startPage} endPage={book.endPage} onClose={() => setBookOpen(false)} embedded showHeader/>
        </div>
      </div>
    </div> : <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px] xl:gap-6">
      <div className="order-2 min-w-0 space-y-5 xl:order-1">{player}{questions}</div>
      <div className="order-1 min-w-0 xl:order-2"><details className="group mb-3 rounded-2xl border border-border bg-card xl:hidden"><summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 text-sm font-black"><span className="min-w-0 flex-1">{t("lessonContents")}</span><ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180"/></summary><div className="border-t border-border p-2">{sidebar}</div></details><div className="hidden xl:block">{sidebar}</div></div>
    </div>}
  </LessonWorkspaceContext.Provider>;
}
