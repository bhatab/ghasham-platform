"use client";

import { useMemo, useState, type ReactNode } from "react";

import { saveFreeBook, saveFreeTestSource } from "@/actions/admin/free-content";
import { Button } from "@/components/ui/button";
import SelectMenu from "@/components/ui/SelectMenu";

export type FreeBookFormCopy = {
  name: string;
  sourceType: string;
  upload: string;
  external: string;
  file: string;
  externalUrl: string;
  visibility: string;
  visible: string;
  hidden: string;
  save: string;
};

export type FreeBookFormRow = {
  id: string;
  title: string;
  filePath: string | null;
  externalUrl: string | null;
  isVisible: boolean;
  sortOrder: number;
};

const inputClass = "h-[2.625rem] rounded-xl border border-border bg-background px-3 text-sm font-bold text-foreground outline-none transition hover:border-foreground/20 focus:border-brand focus:ring-2 focus:ring-brand/10";

export function FreeBookAdminForm({ copy, book }: { copy: FreeBookFormCopy; book?: FreeBookFormRow }) {
  const [sourceType, setSourceType] = useState<"upload" | "external">(book?.filePath ? "upload" : "external");
  const [visibility, setVisibility] = useState(book?.isVisible === false ? "false" : "true");
  return (
    <form action={saveFreeBook} className="grid gap-4">
      {book && <input type="hidden" name="id" value={book.id} />}
      <input type="hidden" value="upload" readOnly aria-hidden="true" />
      <input type="hidden" value="external" readOnly aria-hidden="true" />
      <input type="hidden" name="sourceType" value={sourceType} />
      <input type="hidden" name="isVisible" value={visibility} />
      <Field label={copy.name}><input name="title" required maxLength={180} defaultValue={book?.title ?? ""} className={inputClass} /></Field>
      <SelectField label={copy.sourceType} value={sourceType} onValueChange={setSourceType} options={[{ value: "upload", label: copy.upload }, { value: "external", label: copy.external }]} />
      {sourceType === "upload" ? (
        <Field label={copy.file}><input name="file" type="file" accept="application/pdf,.pdf" className="min-h-[2.625rem] rounded-xl border border-border bg-background p-2.5 text-sm font-bold file:me-3 file:rounded-lg file:border-0 file:bg-muted file:px-3 file:py-1.5 file:text-xs file:font-black" /></Field>
      ) : (
        <Field label={copy.externalUrl}><input name="externalUrl" type="url" required defaultValue={book?.externalUrl ?? ""} className={inputClass} /></Field>
      )}
      <SelectField label={copy.visibility} value={visibility} onValueChange={setVisibility} options={[{ value: "true", label: copy.visible }, { value: "false", label: copy.hidden }]} />
      <Button type="submit" color="brand" className="w-full sm:w-fit sm:justify-self-end">{copy.save}</Button>
    </form>
  );
}

export type FreeTestCourseOption = {
  id: string;
  label: string;
  curricula: Array<{ groupId: string; name: string }>;
};

export type FreeTestSourceRow = {
  id: string;
  title: string;
  courseId: string | null;
  curriculumGroupId: string | null;
  trainingEnabled: boolean;
  mockEnabled: boolean;
  isVisible: boolean;
  sortOrder: number;
};

export type FreeTestFormCopy = {
  name: string;
  course: string;
  curriculum: string;
  chooseCourse: string;
  chooseCurriculum: string;
  visibility: string;
  visible: string;
  hidden: string;
  save: string;
};

export function FreeTestSourceAdminForm({ copy, courses, source, mode }: { copy: FreeTestFormCopy; courses: FreeTestCourseOption[]; source?: FreeTestSourceRow; mode: "training" | "mock" }) {
  const fallbackCourse = source?.courseId ?? courses[0]?.id ?? "";
  const [courseId, setCourseId] = useState(fallbackCourse);
  const curricula = useMemo(() => courses.find((course) => course.id === courseId)?.curricula ?? [], [courseId, courses]);
  const sourceGroup = source?.courseId === courseId ? source?.curriculumGroupId : null;
  const initialGroup = curricula.some((item) => item.groupId === sourceGroup) ? sourceGroup ?? "" : curricula[0]?.groupId ?? "";
  const [curriculumGroupId, setCurriculumGroupId] = useState(initialGroup);
  const [visibility, setVisibility] = useState(source?.isVisible === false ? "false" : "true");

  const changeCourse = (next: string) => {
    setCourseId(next);
    const nextCurricula = courses.find((course) => course.id === next)?.curricula ?? [];
    setCurriculumGroupId(nextCurricula[0]?.groupId ?? "");
  };

  return (
    <form action={saveFreeTestSource} className="grid gap-4">
      {source && <input type="hidden" name="id" value={source.id} />}
      <input type="hidden" name="courseId" value={courseId} />
      <input type="hidden" name="curriculumGroupId" value={curriculumGroupId} />
      <input type="hidden" name="trainingEnabled" value={String(mode === "training" ? true : source?.trainingEnabled ?? false)} />
      <input type="hidden" name="mockEnabled" value={String(mode === "mock" ? true : source?.mockEnabled ?? false)} />
      <input type="hidden" name="isVisible" value={visibility} />
      <Field label={copy.name}><input name="title" required maxLength={180} defaultValue={source?.title ?? ""} className={inputClass} /></Field>
      <SelectField label={copy.course} value={courseId} onValueChange={changeCourse} options={[{ value: "", label: copy.chooseCourse }, ...courses.map((course) => ({ value: course.id, label: course.label }))]} />
      <SelectField label={copy.curriculum} value={curriculumGroupId} onValueChange={setCurriculumGroupId} disabled={!courseId} options={[{ value: "", label: copy.chooseCurriculum }, ...curricula.map((curriculum) => ({ value: curriculum.groupId, label: curriculum.name }))]} />
      <SelectField label={copy.visibility} value={visibility} onValueChange={setVisibility} options={[{ value: "true", label: copy.visible }, { value: "false", label: copy.hidden }]} />
      <Button type="submit" color="brand" className="w-full sm:w-fit sm:justify-self-end">{copy.save}</Button>
    </form>
  );
}

function SelectField<T extends string>({ label, value, onValueChange, options, disabled = false }: { label: string; value: T; onValueChange: (value: T) => void; options: Array<{ value: T; label: string }>; disabled?: boolean }) {
  return (
    <label className="grid gap-2 text-sm font-black text-foreground">
      <span>{label}</span>
      <SelectMenu value={value} onValueChange={onValueChange} options={options} disabled={disabled} className="h-[2.625rem] w-full" ariaLabel={label} />
    </label>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="grid gap-2 text-sm font-black text-foreground"><span>{label}</span>{children}</label>;
}
