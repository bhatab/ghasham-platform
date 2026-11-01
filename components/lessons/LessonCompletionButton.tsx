"use client";

import { Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

import { setLessonCompletion } from "@/actions/lessons";
import { cn } from "@/lib/utils";

const LESSON_COMPLETION_EVENT = "ghasham:lesson-completion";

export function LessonCompletionButton({ lessonId, completed }: { lessonId: string; completed: boolean }) {
  const t = useTranslations("Lessons");
  const router = useRouter();
  const [value, setValue] = useState(completed);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setValue(completed));
    return () => window.cancelAnimationFrame(frame);
  }, [completed]);

  useEffect(() => {
    const handle = (event: Event) => {
      const detail = (event as CustomEvent<{ lessonId?: string; completed?: boolean }>).detail;
      if (detail?.lessonId === lessonId && typeof detail.completed === "boolean") setValue(detail.completed);
    };
    window.addEventListener(LESSON_COMPLETION_EVENT, handle);
    return () => window.removeEventListener(LESSON_COMPLETION_EVENT, handle);
  }, [lessonId]);

  return (
    <button
      type="button"
      disabled={pending}
      aria-label={value ? t("markIncomplete") : t("markCompleted")}
      title={value ? t("markIncomplete") : t("markCompleted")}
      onClick={async () => {
        if (pending) return;
        const previous = value;
        const next = !previous;
        setValue(next);
        setPending(true);
        try {
          const result = await setLessonCompletion(lessonId, next);
          if (!result.ok) {
            setValue(previous);
            return;
          }
          window.dispatchEvent(new CustomEvent(LESSON_COMPLETION_EVENT, { detail: { lessonId, completed: next } }));
          router.refresh();
        } catch {
          setValue(previous);
        } finally {
          setPending(false);
        }
      }}
      className={cn(
        "grid size-7 shrink-0 cursor-pointer place-items-center rounded-full border transition disabled:cursor-default",
        value
          ? "border-success bg-success text-white"
          : "border-border bg-background text-muted-foreground hover:border-brand/40 hover:text-foreground",
      )}
    >
      <Check className="size-3.5" />
    </button>
  );
}
