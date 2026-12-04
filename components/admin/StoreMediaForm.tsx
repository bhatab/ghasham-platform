"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { saveStoreProductMedia, type SaveStoreMediaResult } from "@/actions/admin/store";
import { AdminSelectField } from "@/components/admin/AdminSelectField";
import { QuestionImagePicker } from "@/components/admin/QuestionImagePicker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/Input";
import { StarRating } from "@/components/ui/StarRating";
import StableButtonContent from "@/components/ui/StableButtonContent";
import { Textarea } from "@/components/ui/Textarea";

type Kind = "TESTIMONIAL" | "STUDENT_SCORE";
const field = "grid gap-2 text-sm font-bold";
const imageTypes = ["image/png", "image/jpeg", "image/webp"];

export function StoreMediaForm({ kind, maxImageBytes }: { kind: Kind; maxImageBytes: number }) {
  const t = useTranslations("AdminStoreMedia");
  const router = useRouter();
  const review = kind === "TESTIMONIAL";
  const [formKey, setFormKey] = useState(0);
  const [examType, setExamType] = useState("EARLY");
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<SaveStoreMediaResult | { ok: false; error: "INVALID_INPUT" } | null>(null);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending || !event.currentTarget.reportValidity()) return;
    const data = new FormData(event.currentTarget);
    setResult(null);
    startTransition(async () => {
      try {
        const response = await saveStoreProductMedia(data);
        setResult(response);
        if (response.ok) {
          setFormKey((value) => value + 1);
          setExamType("EARLY");
          router.refresh();
        }
      } catch {
        setResult({ ok: false, error: "SAVE_FAILED" });
      }
    });
  };

  const errorKey = !result || result.ok ? null : ({
    FORBIDDEN: "saveFailed", INVALID_INPUT: "invalidInput", INVALID_IMAGE: "invalidImage",
    MISSING_IMAGE: "missingImage", INVALID_REVIEW: "invalidReview", INVALID_RATING: "invalidRating",
    INVALID_SCORE: "invalidScore", INVALID_SORT: "invalidSort", SAVE_FAILED: "saveFailed",
  } as const)[result.error];

  return <div className="grid gap-3">
    <form key={formKey} onSubmit={submit} onInvalidCapture={() => setResult({ ok: false, error: "INVALID_INPUT" })} aria-busy={pending} className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="kind" value={kind} />
      <label className={field}>{t("sortOrder")}<Input name="sortOrder" type="number" min="0" max="10000" step="1" defaultValue="0" dir="ltr" disabled={pending} /></label>
      {review ? <>
        <label className={field}>{t("studentName")}<Input name="studentName" required maxLength={180} disabled={pending} /></label>
        <div className={`${field} sm:col-span-2`}><span>{t("rating")}</span><StarRating name="rating" label={t("rating")} /></div>
        <label className={`${field} sm:col-span-2`}>{t("reviewAr")}<Textarea name="reviewTextAr" required maxLength={10000} rows={4} disabled={pending} /></label>
        <label className={`${field} sm:col-span-2`}>{t("reviewEn")}<Textarea name="reviewTextEn" maxLength={10000} rows={3} dir="ltr" disabled={pending} /></label>
      </> : <>
        <AdminSelectField name="examType" label={t("examType")} defaultValue="EARLY" options={[{ value: "EARLY", label: t("early") }, { value: "STANDARD", label: t("standard") }]} onValueChange={setExamType} disabled={pending} />
        <label className={field}>{t("score")}<Input name="score" type="number" min="0" max={examType === "EARLY" ? 1000 : 100} step="1" required dir="ltr" disabled={pending} /></label>
        <p className="text-xs text-muted-foreground sm:col-span-2">{t("scoreHint")}</p>
      </>}
      <div className="sm:col-span-2"><QuestionImagePicker name="image" label={t(review ? "optionalImage" : "requiredImage")} hint={t(review ? "reviewImageHint" : "scoreImageHint")} removeLabel={t("clearImage")} maxBytes={maxImageBytes} acceptedTypes={imageTypes} required={!review} errors={{ invalid: t("invalidImage"), tooLarge: t("imageTooLarge") }} /></div>
      <Button type="submit" color="brand" disabled={pending} className="sm:col-span-2"><StableButtonContent loading={pending}>{t("save")}</StableButtonContent></Button>
      {pending && <p role="status" className="text-sm font-bold text-muted-foreground sm:col-span-2">{t("saving")}</p>}
    </form>
    {result && <p role={result.ok ? "status" : "alert"} className={`rounded-xl border px-4 py-3 text-sm font-bold ${result.ok ? "border-success/25 bg-success/5 text-success" : "border-destructive/25 bg-destructive/5 text-destructive"}`}>{result.ok ? t("saved") : t(errorKey ?? "saveFailed")}</p>}
  </div>;
}
