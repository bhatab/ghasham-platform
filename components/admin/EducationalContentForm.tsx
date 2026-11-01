"use client";

import { useMemo, useState } from "react";

import { AdminDateField } from "@/components/admin/AdminDateField";
import { Button } from "@/components/ui/Button";
import SelectMenu from "@/components/ui/SelectMenu";
import { cn } from "@/lib/utils";

type ContentData = {
  id: string;
  shortCode: string;
  startingDate: string;
  endingDate: string;
  isActive: boolean;
};

type SourceContent = ContentData & { displayName: string };

type Copy = {
  contentType: string;
  tahsili: string;
  saat: string;
  contentSchedule: string;
  regular: string;
  early: string;
  year: string;
  startDate: string;
  endDate: string;
  activeLabel: string;
  copyFromExisting: string;
  sourceContent: string;
  structure: string;
  books: string;
  questions: string;
  explanations: string;
  students: string;
  enabled: string;
  disabled: string;
  saveChanges: string;
  createEducationalContent: string;
};

const fieldClass = "h-[2.625rem] rounded-xl border border-border bg-background px-3 text-sm font-bold text-foreground outline-none transition hover:border-foreground/20 focus:border-brand focus:ring-2 focus:ring-brand/10";

type SourceSetter = React.Dispatch<React.SetStateAction<Set<string>>>;

export function EducationalContentForm({
  action,
  content,
  sources,
  canMigrateBooks,
  canMigrateStudents,
  copy,
  locale,
}: {
  action: (data: FormData) => Promise<void>;
  content?: ContentData;
  sources: SourceContent[];
  canMigrateBooks: boolean;
  canMigrateStudents: boolean;
  copy: Copy;
  locale: string;
}) {
  const examType = (content?.shortCode.slice(0, 1).toLowerCase() === "e" ? "e" : "a") as "a" | "e";
  const scheduleType = (content?.shortCode.slice(1, 2).toLowerCase() === "e" ? "e" : "n") as "n" | "e";
  const year = content?.shortCode.slice(2) ?? new Date().getFullYear().toString();
  const [exam, setExam] = useState<"a" | "e">(examType);
  const [schedule, setSchedule] = useState<"n" | "e">(scheduleType);
  const [copyEnabled, setCopyEnabled] = useState(false);
  const [structureSources, setStructureSources] = useState<Set<string>>(() => new Set());
  const [bookSources, setBookSources] = useState<Set<string>>(() => new Set());
  const [questionSources, setQuestionSources] = useState<Set<string>>(() => new Set());
  const [explanationSources, setExplanationSources] = useState<Set<string>>(() => new Set());
  const [studentSources, setStudentSources] = useState<Set<string>>(() => new Set());

  const availableSources = useMemo(() => sources.filter((source) => source.id !== content?.id), [content?.id, sources]);
  const canCopy = !content && availableSources.length > 0;

  const toggle = (setter: SourceSetter, id: string) => {
    setter((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <form action={action} className="grid gap-5">
      {content && <input type="hidden" name="courseId" value={content.id} />}
      <input type="hidden" name="examType" value={exam} />
      <input type="hidden" name="scheduleType" value={schedule} />

      <div className="grid gap-4 sm:grid-cols-3">
        <label className="grid gap-2 text-sm font-bold text-foreground">
          <span>{copy.contentType}</span>
          <SelectMenu value={exam} onValueChange={setExam} options={[{ value: "a", label: copy.tahsili }, { value: "e", label: copy.saat }]} className="h-[2.625rem] w-full" ariaLabel={copy.contentType} />
        </label>
        <label className="grid gap-2 text-sm font-bold text-foreground">
          <span>{copy.contentSchedule}</span>
          <SelectMenu value={schedule} onValueChange={setSchedule} options={[{ value: "n", label: copy.regular }, { value: "e", label: copy.early }]} className="h-[2.625rem] w-full" ariaLabel={copy.contentSchedule} />
        </label>
        <label className="grid gap-2 text-sm font-bold text-foreground">
          <span>{copy.year}</span>
          <input name="year" type="number" inputMode="numeric" required min="2000" max="2999" defaultValue={year} className={fieldClass} />
        </label>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <AdminDateField name="startingDate" label={copy.startDate} defaultValue={content?.startingDate} locale={locale} />
        <AdminDateField name="endingDate" label={copy.endDate} defaultValue={content?.endingDate} locale={locale} />
      </div>

      <label className="admin-choice-card">
        <input name="isActive" type="checkbox" value="true" defaultChecked={content?.isActive ?? true} />
        <span>{copy.activeLabel}</span>
      </label>

      {canCopy && (
        <section className="grid gap-4">
          <button
            type="button"
            aria-pressed={copyEnabled}
            onClick={() => setCopyEnabled((value) => !value)}
            className={cn("admin-choice-card w-full justify-between text-start", copyEnabled && "is-selected")}
          >
            <span className="text-sm font-black text-foreground">{copy.copyFromExisting}</span>
            <span className={cn("rounded-full px-2.5 py-1 text-xs font-black", copyEnabled ? "bg-brand/10 text-brand" : "bg-muted text-muted-foreground")}>{copyEnabled ? copy.enabled : copy.disabled}</span>
          </button>

          {copyEnabled && (
            <div className="overflow-hidden rounded-2xl border border-border bg-card">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[940px] text-sm">
                  <thead className="border-b border-border bg-muted/35 text-xs font-black text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3 text-start">{copy.sourceContent}</th>
                      <th className="px-3 py-3 text-center">{copy.structure}</th>
                      {canMigrateBooks && <th className="px-3 py-3 text-center">{copy.books}</th>}
                      <th className="px-3 py-3 text-center">{copy.questions}</th>
                      <th className="px-3 py-3 text-center">{copy.explanations}</th>
                      {canMigrateStudents && <th className="px-3 py-3 text-center">{copy.students}</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {availableSources.map((source) => {
                      const structureOn = structureSources.has(source.id);
                      const booksOn = bookSources.has(source.id);
                      const questionsOn = questionSources.has(source.id);
                      const explanationsOn = explanationSources.has(source.id);
                      const studentsOn = studentSources.has(source.id);
                      return (
                        <tr key={source.id}>
                          <td className="px-4 py-3 font-black text-foreground">{source.displayName}</td>
                          <CopyCell inputName="migrationStructureFromCourseIds" sourceId={source.id} active={structureOn} onClick={() => toggle(setStructureSources, source.id)} copy={copy} />
                          {canMigrateBooks && <CopyCell inputName="migrationBooksFromCourseIds" sourceId={source.id} active={booksOn} onClick={() => toggle(setBookSources, source.id)} copy={copy} />}
                          <CopyCell inputName="migrationQuestionsFromCourseIds" sourceId={source.id} active={questionsOn} onClick={() => toggle(setQuestionSources, source.id)} copy={copy} />
                          <CopyCell inputName="migrationExplanationsFromCourseIds" sourceId={source.id} active={explanationsOn} onClick={() => toggle(setExplanationSources, source.id)} copy={copy} />
                          {canMigrateStudents && <CopyCell inputName="migrationStudentsFromCourseIds" sourceId={source.id} active={studentsOn} onClick={() => toggle(setStudentSources, source.id)} copy={copy} />}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      <Button type="submit" color="brand" className="w-full sm:w-fit sm:justify-self-end">
        {content ? copy.saveChanges : copy.createEducationalContent}
      </Button>
    </form>
  );
}

function CopyCell({ inputName, sourceId, active, onClick, copy }: { inputName: string; sourceId: string; active: boolean; onClick: () => void; copy: Pick<Copy, "enabled" | "disabled"> }) {
  return (
    <td className="px-3 py-3 text-center">
      {active && <input type="hidden" name={inputName} value={sourceId} />}
      <ToggleButton active={active} onClick={onClick} enabled={copy.enabled} disabled={copy.disabled} />
    </td>
  );
}

function ToggleButton({ active, onClick, enabled, disabled }: { active: boolean; onClick: () => void; enabled: string; disabled: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex h-9 min-w-20 items-center justify-center rounded-lg border px-3 text-xs font-black transition",
        active ? "border-brand/30 bg-brand/10 text-brand" : "border-border bg-background text-muted-foreground hover:bg-muted/40",
      )}
    >
      {active ? enabled : disabled}
    </button>
  );
}
