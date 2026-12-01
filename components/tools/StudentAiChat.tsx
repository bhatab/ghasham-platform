"use client";

import { Bot, ImagePlus, Send, Square, X } from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useTranslations } from "next-intl";

import { SafeAiMessage, TypingSafeAiMessage } from "@/components/ai/SafeAiMessage";
import { AiThinkingLabel } from "@/components/ai/AiThinkingLabel";
import { AiAssistantName } from "@/components/ai/AiAssistantButton";
import { useVisualViewport } from "@/hooks/useVisualViewport";
import { useAiStatus } from "@/hooks/useAiStatus";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/lib/utils";

type ChatMessage = { id: string; role: "user" | "assistant"; content: string; animate?: boolean };

function messageId(role: ChatMessage["role"]) {
  return `${role}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function compressImage(file: File) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw new Error("BAD_IMAGE");
  const bitmap = await createImageBitmap(file);
  try {
    const max = 1024;
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("NO_CANVAS");
    ctx.drawImage(bitmap, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.76));
    if (!blob) throw new Error("IMAGE_FAILED");
    if (blob.size > 1_250_000) throw new Error("IMAGE_TOO_LARGE");
    return new File([blob], "student-image.jpg", { type: "image/jpeg" });
  } finally {
    bitmap.close();
  }
}

export default function StudentAiChat({
  assistantName,
  allowImage = true,
  className,
}: {
  assistantName: string;
  allowImage?: boolean;
  className?: string;
}) {
  const t = useTranslations("Tools.ai");
  const toast = useToast();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const requestController = useRef<AbortController | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageUrl, setImageUrl] = useState("");
  const [draftPrefix, setDraftPrefix] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const viewport = useVisualViewport();
  const aiStatus = useAiStatus();
  const viewportHeight = viewport.height || (typeof window === "undefined" ? 800 : window.innerHeight);
  const hasDraftInput = !draftPrefix || Boolean(imageFile) || (message.startsWith(draftPrefix) ? Boolean(message.slice(draftPrefix.length).trim()) : Boolean(message.trim()));

  useEffect(() => {
    const element = bottomRef.current;
    if (!element) return;
    const frame = window.requestAnimationFrame(() => element.scrollIntoView({ block: "end", behavior: "smooth" }));
    return () => window.cancelAnimationFrame(frame);
  }, [aiStatus?.enabled, busy, messages]);

  const clearImage = () => {
    if (imageUrl) URL.revokeObjectURL(imageUrl);
    setImageUrl("");
    setImageFile(null);
    if (fileRef.current) fileRef.current.value = "";
  };

  const chooseImage = async (file: File | null) => {
    if (!file) return;
    try {
      const compressed = await compressImage(file);
      clearImage();
      setImageFile(compressed);
      setImageUrl(URL.createObjectURL(compressed));
    } catch {
      toast.error(t("imageError"));
    }
  };

  const send = async (prompt?: string) => {
    const clean = (prompt ?? message).trim().slice(0, 900);
    if ((!clean && !imageFile) || busy) return;
    if (!prompt && draftPrefix && message.startsWith(draftPrefix) && !message.slice(draftPrefix.length).trim() && !imageFile) return;
    const text = clean || t("imageOnlyPrompt");
    const userEntry: ChatMessage = { id: messageId("user"), role: "user", content: text };
    const next = [...messages, userEntry];
    setMessages(next);
    setMessage("");
    setDraftPrefix("");
    setBusy(true);
    const controller = new AbortController();
    requestController.current = controller;
    try {
      const form = new FormData();
      form.set("message", text);
      form.set("history", JSON.stringify(next.slice(-7, -1).map(({ role, content }) => ({ role, content }))));
      if (imageFile && allowImage) form.set("image", imageFile);
      const response = await fetch("/api/tools/ai", { method: "POST", body: form, signal: controller.signal });
      const payload = (await response.json().catch(() => ({}))) as { reply?: string; error?: string };
      if (response.status === 429) {
        setMessages((current) => [...current, { id: messageId("assistant"), role: "assistant", content: payload.error === "AI_LIMIT_REACHED" ? t("monthlyTokenLimit") : t("rateLimited"), animate: true }]);
        return;
      }
      if (!response.ok || !payload.reply) {
        const key = payload.error === "IMAGE_TOO_LARGE" ? "imageError" : payload.error === "AI_CONTEXT_LIMIT" ? "AI_CONTEXT_LIMIT" : "notAvailable";
        throw new Error(key);
      }
      setMessages((current) => [...current, { id: messageId("assistant"), role: "assistant", content: payload.reply!, animate: true }]);
      clearImage();
    } catch (error) {
      if (controller.signal.aborted) return;
      const key = (error as Error).message;
      const content = key === "imageError" ? t("imageError") : key === "AI_CONTEXT_LIMIT" ? t("contextLimit") : t("notAvailable", { name: assistantName });
      setMessages((current) => [...current, { id: messageId("assistant"), role: "assistant", content, animate: true }]);
    } finally {
      if (requestController.current === controller) requestController.current = null;
      setBusy(false);
    }
  };

  const stop = () => requestController.current?.abort();

  return (
    <div style={{ "--ai-visible-height": `${viewportHeight}px` } as CSSProperties} className={cn("student-ai-chat flex h-[min(760px,calc(var(--ai-visible-height)-190px))] min-h-[min(560px,calc(var(--ai-visible-height)-190px))] max-h-[calc(var(--ai-visible-height)-190px)] flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-sm", className)}>
      <div className="flex items-center gap-3 border-b border-border p-4 sm:p-5">
        <span className="grid size-10 place-items-center rounded-xl bg-brand/10 text-brand"><Bot className="size-5" /></span>
        <h2 className="font-black"><AiAssistantName assistantName={assistantName} /></h2>
      </div>
      <div ref={scrollRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-4 sm:p-5">
        {!messages.length && aiStatus?.enabled !== false && <>
          <div className="rounded-2xl border border-dashed border-border bg-background p-4 text-sm font-semibold leading-7 text-muted-foreground">{t("welcome", { name: assistantName })}</div>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => { const prefix = t("suggestionQuestionPrefix"); setDraftPrefix(prefix); setMessage(prefix); requestAnimationFrame(() => composerRef.current?.focus()); }} className="rounded-full border border-border bg-background px-3 py-2 text-xs font-bold transition hover:bg-muted disabled:opacity-45">{t("suggestionQuestion")}</button>
            <button type="button" disabled={busy} onClick={() => void send(t("suggestionStudyPrompt"))} className="rounded-full border border-border bg-background px-3 py-2 text-xs font-bold transition hover:bg-muted disabled:opacity-45">{t("suggestionStudy")}</button>
            <button type="button" disabled={busy} onClick={() => void send(t("suggestionQuizPrompt"))} className="rounded-full border border-border bg-background px-3 py-2 text-xs font-bold transition hover:bg-muted disabled:opacity-45">{t("suggestionQuiz")}</button>
          </div>
          {draftPrefix && !hasDraftInput && <p className="px-1 text-xs font-medium text-muted-foreground">{t("suggestionQuestionHelp")}</p>}
        </>}
        {aiStatus?.enabled === false && !messages.some((entry) => entry.role === "assistant" && entry.content === t("notAvailable", { name: assistantName })) && (
          <div className="flex justify-start"><div className="max-w-[88%] rounded-2xl border border-border bg-background px-3.5 py-2.5 text-sm font-semibold leading-6"><SafeAiMessage text={t("notAvailable", { name: assistantName })} /></div></div>
        )}
        {messages.map((entry) => (
          <div key={entry.id} className={cn("flex", entry.role === "user" ? "justify-end" : "justify-start")}>
            <div className={cn("max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm font-semibold leading-6", entry.role === "user" ? "bg-foreground text-background" : "border border-border bg-background")}>
              {entry.role === "assistant" ? entry.animate ? <TypingSafeAiMessage text={entry.content} onDone={() => setMessages((current) => current.map((item) => item.id === entry.id ? { ...item, animate: false } : item))} /> : <SafeAiMessage text={entry.content} /> : <span className="whitespace-pre-wrap">{entry.content}</span>}
            </div>
          </div>
        ))}
        {busy && <div className="inline-flex items-center rounded-2xl border border-border bg-background px-3.5 py-2.5 text-xs font-bold text-muted-foreground"><AiThinkingLabel>{t("thinking")}</AiThinkingLabel></div>}
        <div ref={bottomRef} aria-hidden="true" />
      </div>
      <div className="border-t border-border p-3 sm:p-4">
        {imageUrl && allowImage && <div className="mb-3 flex items-center gap-3 rounded-xl border border-border bg-background p-2"><Image src={imageUrl} alt="" width={80} height={80} unoptimized className="size-16 rounded-lg object-cover" /><span className="min-w-0 flex-1 truncate text-xs font-bold text-muted-foreground">{t("imageReady")}</span><button type="button" onClick={clearImage} className="grid size-8 place-items-center rounded-lg border border-border"><X className="size-4" /></button></div>}
        <div className="flex items-end gap-2">
          {allowImage && <><input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(event) => void chooseImage(event.target.files?.[0] ?? null)} /><button type="button" disabled={busy} onClick={() => fileRef.current?.click()} className="grid size-10 shrink-0 place-items-center rounded-xl border border-border bg-background transition hover:bg-muted disabled:opacity-45" aria-label={t("addImage")}><ImagePlus className="size-4" /></button></>}
          <textarea ref={composerRef} value={message} disabled={busy} aria-busy={busy} onChange={(event) => setMessage(event.target.value.slice(0, 900))} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void send(); } }} rows={1} maxLength={900} placeholder={t("placeholder")} className="max-h-28 min-h-10 flex-1 resize-none rounded-xl border border-border bg-background px-3 py-2 text-sm font-semibold outline-none focus:border-brand disabled:cursor-not-allowed disabled:opacity-60" />
          {busy ? <button type="button" onClick={stop} className="grid size-10 shrink-0 place-items-center rounded-xl border border-border bg-background text-foreground transition hover:bg-muted" aria-label={t("stop")} title={t("stop")}><Square className="size-3.5 fill-current" /></button> : <button type="button" disabled={(!message.trim() && !imageFile) || !hasDraftInput} onClick={() => void send()} className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand text-white transition hover:bg-brand-hover disabled:opacity-45" aria-label={t("send")}><Send className="size-4" /></button>}
        </div>
      </div>
    </div>
  );
}
