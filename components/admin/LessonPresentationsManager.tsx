"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { deleteLessonPresentation, saveLessonPresentation } from "@/actions/admin/teacher-resources";
import { AdminModal } from "@/components/admin/AdminModal";
import { BookFilePicker } from "@/components/admin/BookFilePicker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/Input";
import StableButtonContent from "@/components/ui/StableButtonContent";

type Presentation = { id: string; title: string };
type ActionError = "FORBIDDEN" | "INVALID_TITLE" | "NOT_FOUND" | "STORAGE_FAILED" | "FILE_REQUIRED" | "FILE_TOO_LARGE" | "INVALID_PDF";

export function LessonPresentationsManager({ lessonId, lessonTitle, presentations }: { lessonId: string; lessonTitle: string; presentations: Presentation[] }) {
  const t = useTranslations("Admin");
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [items, setItems] = useState(presentations);
  const [pickerKey, setPickerKey] = useState(0);
  const [pending, startTransition] = useTransition();
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  const errorText = (error: ActionError) => {
    switch (error) {
      case "FORBIDDEN": return t("teacherPresentationForbidden");
      case "INVALID_TITLE": return t("teacherPresentationInvalidTitle");
      case "FILE_REQUIRED": return t("teacherPresentationFileRequired");
      case "FILE_TOO_LARGE": return t("fileTooLarge", { max: 20 });
      case "INVALID_PDF": return t("teacherPresentationInvalidPdf");
      case "NOT_FOUND": return t("teacherPresentationNotFound");
      case "STORAGE_FAILED": return t("teacherPresentationStorageFailed");
    }
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage(null);
    const data = new FormData(event.currentTarget);
    startTransition(async () => {
      try {
        const result = await saveLessonPresentation(data);
        if (!result.success) { setMessage({ kind: "error", text: errorText(result.error) }); return; }
        const saved = result.presentation;
        if (saved) setItems((current) => [saved, ...current]);
        formRef.current?.reset();
        setPickerKey((current) => current + 1);
        setMessage({ kind: "success", text: t("teacherPresentationSaved") });
        router.refresh();
      } catch {
        setMessage({ kind: "error", text: t("teacherPresentationStorageFailed") });
      }
    });
  };

  const remove = (id: string) => {
    setMessage(null);
    setDeletingId(id);
    startTransition(async () => {
      try {
        const data = new FormData();
        data.set("presentationId", id);
        const result = await deleteLessonPresentation(data);
        if (!result.success) { setMessage({ kind: "error", text: result.error === "STORAGE_FAILED" ? t("teacherPresentationDeleteFailed") : errorText(result.error) }); return; }
        setItems((current) => current.filter((item) => item.id !== id));
        setMessage({ kind: "success", text: t("teacherPresentationDeleted") });
        router.refresh();
      } catch {
        setMessage({ kind: "error", text: t("teacherPresentationDeleteFailed") });
      } finally {
        setDeletingId(null);
      }
    });
  };

  return <AdminModal title={t("manageTeacherPresentations")} size="md" autoCloseOnSubmit={false} trigger={<Button size="sm" variant="ghost">{t("manageTeacherPresentations")}</Button>}>
    <div className="grid gap-5">
      <form ref={formRef} onSubmit={submit} className="grid gap-4 rounded-xl border border-border p-4">
        <input type="hidden" name="lessonId" value={lessonId} />
        <label className="grid gap-2 text-sm font-bold"><span>{t("teacherPresentationTitle")}</span><Input name="title" required maxLength={180} placeholder={lessonTitle} disabled={pending} /></label>
        <BookFilePicker key={pickerKey} required label={t("teacherPresentationFile")} />
        <p className="text-xs leading-5 text-muted-foreground">{t("teacherPresentationScopeHint")}</p>
        <Button type="submit" color="brand" disabled={pending}><StableButtonContent loading={pending}>{t("uploadTeacherPresentation")}</StableButtonContent></Button>
        {pending && !deletingId && <p role="status" className="text-xs font-bold text-muted-foreground">{t("teacherPresentationSaving")}</p>}
      </form>
      <section className="grid gap-2">
        <h3 className="text-sm font-black">{t("teacherPresentationsList")}</h3>
        {items.map((item) => <div key={item.id} className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-3">
          <span className="min-w-0 flex-1 truncate text-sm font-bold">{item.title}</span>
          <Button type="button" variant="outline" color="destructive" size="sm" disabled={pending} onClick={() => remove(item.id)}><StableButtonContent loading={deletingId === item.id}>{t("deleteTeacherPresentation")}</StableButtonContent></Button>
        </div>)}
        {!items.length && <p className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted-foreground">{t("noTeacherPresentations")}</p>}
      </section>
      {message && <p role={message.kind === "error" ? "alert" : "status"} className={`rounded-xl px-3 py-2 text-sm font-bold ${message.kind === "error" ? "bg-destructive/10 text-destructive" : "bg-success/10 text-success"}`}>{message.text}</p>}
    </div>
  </AdminModal>;
}
