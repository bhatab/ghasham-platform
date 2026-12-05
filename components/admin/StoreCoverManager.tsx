"use client";

import Image from "next/image";
import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { assignLegacyStoreCover, chooseStoreCoverSource, generateStoreCover, removeManualStoreCover, removeStoreCoverSlot, saveManualStoreCover, saveStoreCoverSlot } from "@/actions/admin/store-covers";
import { QuestionImagePicker } from "@/components/admin/QuestionImagePicker";
import { Button } from "@/components/ui/button";
import StableButtonContent from "@/components/ui/StableButtonContent";

const subjects = ["math", "physics", "chemistry", "biology"] as const;
const kinds = ["FOUNDATION", "COLLECTIONS"] as const;
const acceptedTypes = ["image/png", "image/jpeg", "image/webp"];
type Subject = (typeof subjects)[number];
type Kind = (typeof kinds)[number];
type Slot = { subject: Subject; kind: Kind; imageFileName: string | null; updatedAt: string };
type Legacy = { id: string; title: string; subject: Subject };
type Result = { ok: true } | { ok: false; error: string };

function Status({ result, success }: { result: Result | null; success: string }) {
  const t = useTranslations("AdminStoreCovers");
  if (!result) return null;
  return <p role={result.ok ? "status" : "alert"} className={`rounded-lg px-3 py-2 text-sm font-bold ${result.ok ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive"}`}>{result.ok ? success : t(`errors.${result.error}`)}</p>;
}

function SlotForm({ courseId, productId, slot }: { courseId: string; productId: string; slot: Slot }) {
  const t = useTranslations("AdminStoreCovers");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [result, setResult] = useState<Result | null>(null);
  const [revision, setRevision] = useState(0);
  const label = `${t(slot.subject)} · ${t(slot.kind)}`;
  const run = (work: () => Promise<Result>) => { setResult(null); start(async () => { try { const response = await work(); setResult(response); if (response.ok) { setRevision((value) => value + 1); router.refresh(); } } catch { setResult({ ok: false, error: "saveFailed" }); } }); };
  return <article className="space-y-3 rounded-2xl border border-border bg-card p-4">
    <div className="flex items-start justify-between gap-2"><div><h3 className="font-black">{label}</h3><p className={`mt-1 text-xs font-bold ${slot.imageFileName ? "text-success" : "text-muted-foreground"}`}>{slot.imageFileName ? t("ready") : t("missing")}</p></div>{slot.imageFileName && <Button type="button" size="sm" variant="ghost" color="destructive" disabled={pending} onClick={() => run(() => removeStoreCoverSlot(courseId, slot.subject, slot.kind))}>{t("remove")}</Button>}</div>
    <form onSubmit={(event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const data = new FormData(event.currentTarget); run(() => saveStoreCoverSlot(data)); }} className="grid gap-3">
      <input type="hidden" name="courseId" value={courseId} /><input type="hidden" name="subject" value={slot.subject} /><input type="hidden" name="kind" value={slot.kind} />
      <QuestionImagePicker key={revision} name="file" label={slot.imageFileName ? t("replace") : t("upload")} hint={t("slotHint")} currentFileName={slot.imageFileName} currentSrc={slot.imageFileName ? `/api/admin/store/products/${productId}/slots/${slot.subject}/${slot.kind}?v=${slot.updatedAt}` : null} removeLabel={t("clearSelection")} maxBytes={2_000_000} acceptedTypes={acceptedTypes} allowRemove={false} required errors={{ invalid: t("errors.invalidImage"), tooLarge: t("errors.tooLarge") }} />
      <Button type="submit" disabled={pending}><StableButtonContent loading={pending}>{t("saveSlot")}</StableButtonContent></Button>
    </form>
    <Status result={result} success={t("slotSaved")} />
  </article>;
}

export function StoreCoverManager({ courseId, productId, slots, legacy, coverSource, generatedAvailable, manualAvailable, updatedAt }: { courseId: string; productId: string; slots: Slot[]; legacy: Legacy[]; coverSource: "GENERATED" | "MANUAL"; generatedAvailable: boolean; manualAvailable: boolean; updatedAt: string }) {
  const t = useTranslations("AdminStoreCovers");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [result, setResult] = useState<Result | null>(null);
  const [revision, setRevision] = useState(0);
  const present = slots.filter((slot) => slot.imageFileName).length;
  const run = (work: () => Promise<Result>) => { setResult(null); start(async () => { try { const response = await work(); setResult(response); if (response.ok) { setRevision((value) => value + 1); router.refresh(); } } catch { setResult({ ok: false, error: "saveFailed" }); } }); };
  return <div className="space-y-6">
    <section className="grid gap-5 rounded-2xl border border-border bg-card p-5 lg:grid-cols-[240px_1fr]">
      <Image src={`/api/admin/store/products/${productId}/image?v=${updatedAt}`} alt={t("finalPreview")} width={240} height={240} unoptimized className="aspect-square w-full max-w-60 rounded-xl border border-border object-cover" />
      <div className="space-y-3"><h2 className="text-lg font-black">{t("finalImage")}</h2><p className="text-sm text-muted-foreground">{t("progress", { count: present })}</p><p className="text-sm font-bold">{t(coverSource === "MANUAL" ? "manualSelected" : "generatedSelected")}</p>{coverSource === "GENERATED" && !generatedAvailable && <p className="text-sm text-muted-foreground">{t("fallbackNotice")}</p>}{coverSource === "MANUAL" && !manualAvailable && <p className="text-sm text-muted-foreground">{t("fallbackNotice")}</p>}
        <div className="flex flex-wrap gap-2"><Button type="button" disabled={pending} onClick={() => run(() => generateStoreCover(courseId))}><StableButtonContent loading={pending}>{t("generate")}</StableButtonContent></Button><Button type="button" variant="outline" disabled={pending || coverSource === "GENERATED"} onClick={() => run(() => chooseStoreCoverSource(courseId, "GENERATED"))}>{t("chooseGenerated")}</Button>{manualAvailable && <Button type="button" variant="outline" disabled={pending || coverSource === "MANUAL"} onClick={() => run(() => chooseStoreCoverSource(courseId, "MANUAL"))}>{t("chooseManual")}</Button>}</div><Status result={result} success={t("updated")} />
      </div>
    </section>
    <section className="space-y-3 rounded-2xl border border-border bg-card p-5"><h2 className="text-lg font-black">{t("manualHeading")}</h2><p className="text-sm text-muted-foreground">{t("manualHint")}</p><form onSubmit={(event) => { event.preventDefault(); const data = new FormData(event.currentTarget); run(() => saveManualStoreCover(data)); }} className="grid gap-3"><input type="hidden" name="courseId" value={courseId} /><QuestionImagePicker key={revision} name="file" label={t("manualUpload")} hint={t("manualFileHint")} currentSrc={manualAvailable ? `/api/admin/store/products/${productId}/image?source=manual&v=${updatedAt}` : null} removeLabel={t("clearSelection")} maxBytes={5_000_000} acceptedTypes={acceptedTypes} allowRemove={false} required errors={{ invalid: t("errors.invalidImage"), tooLarge: t("errors.tooLarge") }} /><div className="flex flex-wrap gap-2"><Button type="submit" disabled={pending}><StableButtonContent loading={pending}>{t("saveManual")}</StableButtonContent></Button>{manualAvailable && <Button type="button" variant="outline" color="destructive" disabled={pending} onClick={() => run(() => removeManualStoreCover(courseId))}>{t("removeManual")}</Button>}</div></form></section>
    <section className="space-y-4"><div><h2 className="text-lg font-black">{t("slotsHeading")}</h2><p className="text-sm text-muted-foreground">{t("slotsHint")}</p></div><div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">{subjects.flatMap((subject) => kinds.map((kind) => { const slot = slots.find((item) => item.subject === subject && item.kind === kind) ?? { subject, kind, imageFileName: null, updatedAt: "" }; return <SlotForm key={`${subject}-${kind}`} courseId={courseId} productId={productId} slot={slot} />; }))}</div></section>
    {legacy.length > 0 && <section className="space-y-4 rounded-2xl border border-border bg-card p-5"><h2 className="text-lg font-black">{t("legacyHeading")}</h2><p className="text-sm text-muted-foreground">{t("legacyHint")}</p><div className="grid gap-4 md:grid-cols-2">{legacy.map((item) => <div key={item.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-border p-3"><Image src={`/api/admin/store/legacy-covers/${item.id}`} alt={item.title} width={72} height={72} unoptimized className="size-18 rounded-lg object-cover" /><div className="min-w-0 flex-1"><p className="font-bold">{item.title}</p><p className="text-xs text-muted-foreground">{t(item.subject)}</p></div>{kinds.map((kind) => <Button key={kind} type="button" size="sm" variant="outline" disabled={pending} onClick={() => run(() => assignLegacyStoreCover(courseId, item.id, kind))}>{t("assign", { kind: t(kind) })}</Button>)}</div>)}</div><Status result={result} success={t("updated")} /></section>}
  </div>;
}
