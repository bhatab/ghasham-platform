"use client";

import { MessageCircleQuestion, Send, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";

import { askLessonQuestion } from "@/actions/lessons";
import { useToast } from "@/components/ui/Toast";
import StableButtonContent from "@/components/ui/StableButtonContent";

export type LessonQuestionItem = {
  id: string;
  content: string;
  createdAt: string;
  studentName: string;
  answer: null | {
    content: string;
    createdAt: string;
  };
};

export function LessonQuestions({ lessonId, questions }: { lessonId: string; questions: LessonQuestionItem[] }) {
  const t = useTranslations("Lessons");
  const toast = useToast();
  const router = useRouter();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [content, setContent] = useState("");
  const [pending, startTransition] = useTransition();

  const resize = () => {
    const element = textareaRef.current;
    if (!element) return;
    element.style.height = "44px";
    const nextHeight = Math.min(176, Math.max(44, element.scrollHeight));
    element.style.height = `${nextHeight}px`;
    element.style.overflowY = element.scrollHeight > 176 ? "auto" : "hidden";
  };

  const submit = () => {
    const value = content.trim();
    if (value.length < 3 || pending) return;
    startTransition(async () => {
      const result = await askLessonQuestion(lessonId, value);
      if (!result.ok) {
        toast.error(t("questionFailed"));
        return;
      }
      setContent("");
      if (textareaRef.current) {
        textareaRef.current.style.height = "44px";
        textareaRef.current.style.overflowY = "hidden";
      }
      toast.success(t("questionSent"), t("questionSentDescription"));
      router.refresh();
    });
  };

  return (
    <section className="rounded-2xl bg-card p-4 shadow-sm ring-1 ring-border sm:p-5">
      <div className="mb-4 flex items-center gap-2.5">
        <MessageCircleQuestion className="size-5 text-muted-foreground" />
        <h2 className="font-black">{t("questions")}</h2>
      </div>

      <div className="flex items-center gap-2 rounded-2xl bg-background p-2 ring-1 ring-border transition-shadow focus-within:ring-2 focus-within:ring-brand/45">
        <textarea
          ref={textareaRef}
          value={content}
          onChange={(event) => {
            setContent(event.target.value);
            resize();
          }}
          onInput={resize}
          rows={1}
          maxLength={1500}
          placeholder={t("askQuestion")}
          className="h-11 min-h-11 max-h-44 flex-1 resize-none overflow-y-hidden border-0 bg-transparent px-2.5 py-2.5 text-sm leading-6 shadow-none outline-none placeholder:text-muted-foreground placeholder:opacity-100 focus:ring-0"
        />
        <button
          type="button"
          disabled={pending || content.trim().length < 3}
          onClick={submit}
          className="inline-flex h-10 shrink-0 self-center cursor-pointer items-center justify-center gap-2 rounded-xl bg-brand px-3.5 text-sm font-black text-white hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-45"
        >
          <StableButtonContent loading={pending}>
            <Send className="size-4" />
            <span className="hidden sm:inline">{t("sendQuestion")}</span>
          </StableButtonContent>
        </button>
      </div>

      <div className="mt-5 space-y-3">
        {questions.map((question) => (
          <article key={question.id} className="rounded-2xl bg-background/65 p-4 ring-1 ring-border/70 sm:p-5">
            <div className="flex items-start gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">
                <UserRound className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <p className="text-sm font-black text-foreground">{question.studentName}</p>
                  <span className="text-[11px] font-medium text-muted-foreground">{question.createdAt}</span>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-foreground">{question.content}</p>

                {question.answer && (
                  <div className="mt-4 rounded-xl bg-brand/[0.055] p-4 ring-1 ring-brand/15">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-black text-brand">
                      <span>{t("teacherReply")}</span>
                      <span className="font-medium text-muted-foreground">{question.answer.createdAt}</span>
                    </div>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-foreground">{question.answer.content}</p>
                  </div>
                )}
              </div>
            </div>
          </article>
        ))}
        {questions.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">{t("noQuestions")}</p>}
      </div>
    </section>
  );
}
