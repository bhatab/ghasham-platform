"use client";

import { Atom, Beaker, Calculator, FlaskConical, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import type { TestPrepContentSubject, TestPrepSubjectKey } from "@/features/test-prep/model/content-contract";
import { cn } from "@/lib/utils";

type SubjectVisual = {
  icon: LucideIcon;
  iconClass: string;
  selectedLessonClass: string;
};

const subjectVisuals: Record<TestPrepSubjectKey, SubjectVisual> = {
  math: {
    icon: Calculator,
    iconClass: "bg-math/10 text-math",
    selectedLessonClass: "border-math bg-math/10 text-math",
  },
  physics: {
    icon: Atom,
    iconClass: "bg-physics/10 text-physics",
    selectedLessonClass: "border-physics bg-physics/10 text-physics",
  },
  chemistry: {
    icon: Beaker,
    iconClass: "bg-chemistry/10 text-chemistry",
    selectedLessonClass: "border-chemistry bg-chemistry/10 text-chemistry",
  },
  biology: {
    icon: FlaskConical,
    iconClass: "bg-biology/10 text-biology",
    selectedLessonClass: "border-biology bg-biology/10 text-biology",
  },
};

export function StepHeader({ number, title }: { number: number; title: string }) {
  return (
    <div className="mb-5 flex items-center gap-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand text-sm font-black leading-none text-white tabular-nums">
        <span className="block leading-none">{number}</span>
      </span>
      <h2 className="text-lg font-black leading-tight text-foreground">{title}</h2>
    </div>
  );
}

export function SubjectIcon({ subject, className }: { subject: TestPrepSubjectKey; className?: string }) {
  const visual = subjectVisuals[subject];
  const Icon = visual.icon;

  return (
    <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg", visual.iconClass, className)}>
      <Icon className="size-4" />
    </span>
  );
}

export function LessonPicker({
  subjects,
  selectedLessonIds,
  onToggleLesson,
  onSetLessonSelection,
  emptyLabel,
}: {
  subjects: TestPrepContentSubject[];
  selectedLessonIds: string[];
  onToggleLesson: (lessonId: string) => void;
  onSetLessonSelection?: (lessonIds: string[], selected: boolean) => void;
  emptyLabel: string;
}) {
  const t = useTranslations("TestPrep");
  const copyT = useTranslations("TestPrep.ui.builder");
  const selected = new Set(selectedLessonIds);

  if (!subjects.length) {
    return (
      <div className="rounded-xl border border-dashed border-border p-5 text-sm text-muted-foreground">
        {emptyLabel}
      </div>
    );
  }

  return (
    <div className="grid gap-4">
      {subjects.map((subject) => {
        const visual = subjectVisuals[subject.key];
        const sectionGroups = Array.from(
          subject.lessons.reduce((groups, lesson) => {
            const list = groups.get(lesson.sectionTitle) ?? [];
            list.push(lesson);
            groups.set(lesson.sectionTitle, list);
            return groups;
          }, new Map<string, TestPrepContentSubject["lessons"]>()),
        );
        const subjectLessonIds = subject.lessons.map((lesson) => lesson.id);
        const subjectSelected = subjectLessonIds.length > 0 && subjectLessonIds.every((id) => selected.has(id));

        return (
          <div key={`${subject.key}-${subject.curriculumId}`} className="rounded-xl border border-border bg-background p-4">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <SubjectIcon subject={subject.key} />
                <h3 className="text-sm font-black text-foreground sm:text-base">{t(`subjects.${subject.key}`)}</h3>
              </div>
              {onSetLessonSelection && subjectLessonIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => onSetLessonSelection(subjectLessonIds, !subjectSelected)}
                  className="rounded-lg px-2.5 py-1.5 text-[11px] font-black text-brand transition hover:bg-brand/5"
                >
                  {subjectSelected ? copyT("deselectEntireSubject") : copyT("selectEntireSubject")}
                </button>
              )}
            </div>

            {sectionGroups.length ? (
              <div className="grid gap-3">
                {sectionGroups.map(([sectionTitle, lessons]) => {
                  const sectionIds = lessons.map((lesson) => lesson.id);
                  const sectionSelected = sectionIds.length > 0 && sectionIds.every((id) => selected.has(id));
                  return (
                    <div key={sectionTitle} className="rounded-xl border border-border/70 bg-muted/15 p-3">
                      <div className="mb-3 flex items-center justify-between gap-3">
                        <h4 className="text-xs font-black text-foreground sm:text-sm">{sectionTitle}</h4>
                        {onSetLessonSelection && (
                          <button
                            type="button"
                            onClick={() => onSetLessonSelection(sectionIds, !sectionSelected)}
                            className="shrink-0 rounded-lg px-2 py-1 text-[10px] font-black text-brand transition hover:bg-brand/5"
                          >
                            {sectionSelected ? copyT("deselectEntireSection") : copyT("selectEntireSection")}
                          </button>
                        )}
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        {lessons.map((lesson) => {
                          const active = selected.has(lesson.id);
                          return (
                            <button
                              key={lesson.id}
                              type="button"
                              onClick={() => onToggleLesson(lesson.id)}
                              className={cn(
                                "min-h-11 w-full rounded-xl border px-3 py-2 text-xs font-bold transition",
                                active
                                  ? visual.selectedLessonClass
                                  : "border-border bg-card text-foreground hover:border-brand/25 hover:bg-muted/30",
                              )}
                            >
                              <span className="block">{lesson.title}</span>
                              <span className="mt-1 block text-[10px] font-black opacity-65">
                                {t("questionsCount", { count: lesson.questionCount })}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">{t("noLessons")}</p>
            )}
          </div>
        );
      })}
    </div>
  );
}
