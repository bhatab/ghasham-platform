"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { saveStorePdfSample, deleteStorePdfSample } from "@/actions/admin/store-pdf-samples";
import { BookFilePicker } from "@/components/admin/BookFilePicker";
import { AdminSelectField } from "@/components/admin/AdminSelectField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/Input";

const subjects = ["math", "physics", "chemistry", "biology"] as const;
type Subject = (typeof subjects)[number];
type Sample = { id: string; subject: Subject; title: string; previewFileName: string; pageLimit: number; sortOrder: number; isVisible: boolean };

function SampleForm({ courseId, subject, sample }: { courseId: string; subject: Subject; sample?: Sample }) {
  const t = useTranslations("AdminStoreSamples");
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, start] = useTransition();
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  return <form ref={formRef} className="grid gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-2" onSubmit={(event) => {
    event.preventDefault();
    setMessage("");
    const data = new FormData(event.currentTarget);
    start(async () => {
      const result = await saveStorePdfSample(data);
      setError(!result.ok);
      setMessage(result.ok ? t("saved") : t(`errors.${result.error}`));
      if (result.ok) { if (!sample) { formRef.current?.reset(); setRevision((value) => value + 1); } router.refresh(); }
    });
  }}>
    <input type="hidden" name="courseId" value={courseId} />
    <input type="hidden" name="subject" value={subject} />
    {sample && <input type="hidden" name="id" value={sample.id} />}
    <label className="grid gap-1 text-sm font-bold">{t("name")}<Input name="title" required maxLength={191} defaultValue={sample?.title ?? ""} /></label>
    <label className="grid gap-1 text-sm font-bold">{t("order")}<Input name="sortOrder" type="number" min={0} max={10000} required defaultValue={sample?.sortOrder ?? 0} /></label>
    <label className="grid gap-1 text-sm font-bold">{t("pageLimit")}<Input name="pageLimit" type="number" min={1} max={10} required defaultValue={sample?.pageLimit ?? 5} /></label>
    <AdminSelectField name="isVisible" label={t("visibility")} defaultValue={sample?.isVisible === false ? "false" : "true"} options={[{ value: "true", label: t("visible") }, { value: "false", label: t("hidden") }]} />
    <div className="sm:col-span-2"><BookFilePicker key={revision} required={!sample} label={sample ? t("replaceFile") : t("file")} />{sample && <p className="mt-2 text-xs text-muted-foreground">{t("currentFile", { name: sample.previewFileName })}</p>}</div>
    <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
      <Button type="submit" disabled={pending}>{pending ? t("saving") : sample ? t("save") : t("add")}</Button>
      {sample && <><Button asChild type="button" variant="outline"><a href={`/api/admin/store/samples/${sample.id}`} target="_blank" rel="noopener noreferrer">{t("preview")}</a></Button><Button type="button" variant="outline" color="destructive" disabled={pending} onClick={() => { if (!window.confirm(t("confirmDelete"))) return; setMessage(""); start(async () => { const result = await deleteStorePdfSample(courseId, sample.id); setError(!result.ok); setMessage(result.ok ? t("deleted") : t(`errors.${result.error}`)); if (result.ok) router.refresh(); }); }}>{t("delete")}</Button></>}
    </div>
    {message && <p role={error ? "alert" : "status"} className={`text-sm sm:col-span-2 ${error ? "text-destructive" : "text-success"}`}>{message}</p>}
  </form>;
}

export function StorePdfSamplesManager({ courseId, samples }: { courseId: string; samples: Sample[] }) {
  const t = useTranslations("AdminStoreSamples");
  return <div className="space-y-6">{subjects.map((subject) => <section key={subject} className="space-y-4 rounded-2xl border border-border bg-muted/10 p-4 sm:p-6"><h2 className="text-lg font-black">{t(subject)}</h2>{!samples.some((sample) => sample.subject === subject) && <p className="text-sm text-muted-foreground">{t("empty")}</p>}{samples.filter((sample) => sample.subject === subject).map((sample) => <SampleForm key={sample.id} courseId={courseId} subject={subject} sample={sample} />)}<h3 className="text-sm font-black">{t("addSample")}</h3><SampleForm key={`${subject}-new`} courseId={courseId} subject={subject} /></section>)}</div>;
}
