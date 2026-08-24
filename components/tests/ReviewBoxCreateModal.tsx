"use client";

import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { useLocale } from "next-intl";

import ModalPortal from "@/components/ui/ModalPortal";
import StableButtonContent from "@/components/ui/StableButtonContent";
import { useToast } from "@/components/ui/Toast";

type CreatedReviewBox = {
  id: string;
  name: string;
  questionCount: number;
  containsQuestion: boolean;
  updatedAt?: string;
};

export default function ReviewBoxCreateModal({
  open,
  onOpenChange,
  questionId,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  questionId?: string | null;
  onCreated?: (box: CreatedReviewBox) => void;
}) {
  const toast = useToast();
  const locale = useLocale();
  const isArabic = locale.toLowerCase().startsWith("ar");
  const copy = isArabic ? {
    title: "إنشاء صندوق مراجعة", name: "اسم الصندوق", placeholder: "مثال: مراجعة الفصل الأول", cancel: "إلغاء", create: "إنشاء", close: "إغلاق",
    exists: "يوجد صندوق مراجعة بهذا الاسم بالفعل", limit: "وصلت للحد الأعلى من صناديق المراجعة", error: "تعذر إنشاء صندوق المراجعة",
    createdWithQuestion: "تم إنشاء الصندوق وإضافة السؤال", created: "تم إنشاء صندوق المراجعة",
  } : {
    title: "Create review box", name: "Box name", placeholder: "Example: Chapter 1 review", cancel: "Cancel", create: "Create", close: "Close",
    exists: "A review box with this name already exists", limit: "You have reached the review-box limit", error: "Could not create the review box",
    createdWithQuestion: "Review box created and question added", created: "Review box created",
  };
  const [name, setName] = useState("");
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (!open) setName("");
  }, [open]);

  if (!open) return null;

  const createBox = async () => {
    const cleanName = name.trim().replace(/\s+/g, " ");
    if (!cleanName || creating) return;
    setCreating(true);
    try {
      const response = await fetch("/api/tests/review-boxes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: cleanName, ...(questionId ? { questionId } : {}) }),
      });
      const payload = (await response.json().catch(() => ({}))) as { box?: CreatedReviewBox; error?: string };
      if (!response.ok || !payload.box) {
        if (payload.error === "NAME_ALREADY_EXISTS") toast.warning(copy.exists);
        else if (payload.error === "REVIEW_BOX_LIMIT") toast.warning(copy.limit);
        else toast.error(copy.error);
        return;
      }
      onCreated?.(payload.box);
      toast.success(questionId ? copy.createdWithQuestion : copy.created);
      onOpenChange(false);
    } catch {
      toast.error(copy.error);
    } finally {
      setCreating(false);
    }
  };

  return (
    <ModalPortal>
      <div className="fixed inset-0 z-[130] grid place-items-center bg-black/45 p-4" onMouseDown={() => onOpenChange(false)}>
        <div className="w-full max-w-md overflow-hidden rounded-2xl border border-border bg-card shadow-2xl" onMouseDown={(event) => event.stopPropagation()} dir={isArabic ? "rtl" : "ltr"}>
          <div className="flex items-center justify-between gap-4 border-b border-border p-5">
            <h2 className="text-base font-black text-foreground">{copy.title}</h2>
            <button type="button" onClick={() => onOpenChange(false)} className="grid size-9 place-items-center rounded-xl border border-border text-muted-foreground transition hover:bg-muted hover:text-foreground" aria-label={copy.close}><X className="size-4" /></button>
          </div>

          <div className="p-5">
            <label className="grid gap-2 text-sm font-black text-foreground">
              <span>{copy.name}</span>
              <input
                autoFocus
                value={name}
                onChange={(event) => setName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    void createBox();
                  }
                }}
                maxLength={120}
                placeholder={copy.placeholder}
                className="h-11 rounded-xl border border-border bg-background px-3 text-sm font-bold outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/10"
              />
            </label>
          </div>

          <div className="flex justify-end gap-2 border-t border-border p-4">
            <button type="button" onClick={() => onOpenChange(false)} className="h-10 rounded-xl border border-border px-4 text-sm font-black text-muted-foreground transition hover:bg-muted">{copy.cancel}</button>
            <button type="button" disabled={!name.trim() || creating} onClick={() => void createBox()} className="inline-flex h-10 min-w-28 items-center justify-center rounded-xl bg-brand px-4 text-sm font-black text-white transition hover:bg-brand-hover disabled:opacity-50">
              <StableButtonContent loading={creating}>{copy.create}</StableButtonContent>
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
