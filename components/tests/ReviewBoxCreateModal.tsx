"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import StableButtonContent from "@/components/ui/StableButtonContent";
import { useToast } from "@/components/ui/Toast";
import { isArabicLocale } from "@/i18n/format";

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
  createEndpoint = "/api/tests/review-boxes",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  questionId?: string | null;
  onCreated?: (box: CreatedReviewBox) => void;
  createEndpoint?: string;
}) {
  const toast = useToast();
  const locale = useLocale();
  const copyT = useTranslations("TestPrep.ui.reviewBoxCreate");
  const [name, setName] = useState("");
  const [creating, setCreating] = useState(false);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) setName("");
    onOpenChange(nextOpen);
  };

  const createBox = async () => {
    const cleanName = name.trim().replace(/\s+/g, " ");
    if (!cleanName || creating) return;

    setCreating(true);
    try {
      const response = await fetch(createEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: cleanName, ...(questionId ? { questionId } : {}) }),
      });
      const payload = (await response.json().catch(() => ({}))) as { box?: CreatedReviewBox; error?: string };
      if (!response.ok || !payload.box) {
        if (payload.error === "NAME_ALREADY_EXISTS") toast.warning(copyT("exists"));
        else if (payload.error === "REVIEW_BOX_LIMIT") toast.warning(copyT("limit"));
        else toast.error(copyT("error"));
        return;
      }

      onCreated?.(payload.box);
      toast.success(questionId ? copyT("createdWithQuestion") : copyT("created"));
      handleOpenChange(false);
    } catch {
      toast.error(copyT("error"));
    } finally {
      setCreating(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className="max-w-md"
        dir={isArabicLocale(locale) ? "rtl" : "ltr"}
        showClose
        closeLabel={copyT("close")}
      >
        <DialogHeader>
          <DialogTitle>{copyT("title")}</DialogTitle>
        </DialogHeader>

        <DialogBody>
          <Label className="grid gap-2 font-black">
            <span>{copyT("name")}</span>
            <Input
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
              placeholder={copyT("placeholder")}
              className="h-11 font-bold"
            />
          </Label>
        </DialogBody>

        <DialogFooter>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="h-10 rounded-xl border border-border px-4 text-sm font-black text-muted-foreground transition hover:bg-muted"
          >
            {copyT("cancel")}
          </button>
          <button
            type="button"
            disabled={!name.trim() || creating}
            onClick={() => void createBox()}
            className="inline-flex h-10 min-w-28 items-center justify-center rounded-xl bg-brand px-4 text-sm font-black text-white transition hover:bg-brand-hover disabled:opacity-50"
          >
            <StableButtonContent loading={creating}>{copyT("create")}</StableButtonContent>
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
