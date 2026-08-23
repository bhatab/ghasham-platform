"use client";

import { Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { useTranslations } from "next-intl";

import { setLessonCompletion } from "@/actions/lessons";
import { BrandLoader } from "@/components/ui/BrandMark";
import { cn } from "@/lib/utils";

export function LessonCompletionButton({ lessonId, completed }: { lessonId: string; completed: boolean }) {
  const t = useTranslations("Lessons");
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      disabled={pending}
      aria-busy={pending}
      aria-label={completed ? t("markIncomplete") : t("markCompleted")}
      title={completed ? t("markIncomplete") : t("markCompleted")}
      onClick={() => {
        startTransition(async () => {
          await setLessonCompletion(lessonId, !completed);
          router.refresh();
        });
      }}
      className={cn(
        "grid size-7 shrink-0 cursor-pointer place-items-center rounded-full border transition disabled:cursor-wait",
        completed
          ? "border-success bg-success text-white"
          : "border-border bg-background text-transparent hover:border-brand/50 hover:text-brand/40",
      )}
    >
      {pending ? <BrandLoader className="h-4 w-auto text-brand" /> : <Check className="size-3.5" />}
    </button>
  );
}
