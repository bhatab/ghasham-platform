"use client";

import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { useMemo, useState } from "react";
import { LessonCompletionButton } from "@/components/lessons/LessonCompletionButton";
import { cn } from "@/lib/utils";

type SidebarLesson = {
  id: string;
  title: string;
  completed: boolean;
};

type SidebarSection = {
  id: string;
  title: string;
  lessons: SidebarLesson[];
};

export function LessonCurriculumSidebar({
  curriculumId,
  sections,
  selectedLessonId,
}: {
  curriculumId: string;
  sections: SidebarSection[];
  selectedLessonId: string;
}) {
  const selectedSectionId = useMemo(
    () => sections.find((section) => section.lessons.some((lesson) => lesson.id === selectedLessonId))?.id,
    [sections, selectedLessonId],
  );
  const [openSections, setOpenSections] = useState<Set<string>>(() => {
    const first = selectedSectionId ?? sections[0]?.id;
    return new Set(first ? [first] : []);
  });

  const toggleSection = (sectionId: string) => {
    setOpenSections((current) => {
      const next = new Set(current);
      if (next.has(sectionId)) next.delete(sectionId);
      else next.add(sectionId);
      return next;
    });
  };

  return (
    <aside className="min-w-0 overflow-hidden rounded-2xl bg-card shadow-sm ring-1 ring-border lg:sticky lg:top-24">
      <div className="max-h-[calc(100dvh-120px)] overflow-y-auto p-2">
        <div className="space-y-2">
          {sections.map((section) => {
            const open = openSections.has(section.id);
            return (
              <section key={section.id} className="overflow-hidden rounded-xl bg-background/70 ring-1 ring-border/70">
                <button
                  type="button"
                  onClick={() => toggleSection(section.id)}
                  aria-expanded={open}
                  className="flex w-full cursor-pointer items-center gap-3 px-3.5 py-3 text-start transition-colors hover:bg-muted/55"
                >
                  <h3 className="min-w-0 flex-1 truncate text-sm font-black">{section.title}</h3>
                  <ChevronDown
                    className={cn(
                      "size-4 shrink-0 text-muted-foreground transition-transform duration-200",
                      open && "rotate-180",
                    )}
                  />
                </button>

                <div
                  className={cn(
                    "grid transition-[grid-template-rows,opacity] duration-200 ease-out",
                    open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
                  )}
                >
                  <div className="min-h-0 overflow-hidden">
                    <div className="space-y-1 px-2 pb-2">
                      {section.lessons.map((lesson) => {
                        const active = lesson.id === selectedLessonId;
                        return (
                          <div
                            key={lesson.id}
                            className={cn(
                              "flex items-center gap-2 rounded-xl px-2 py-1.5 transition-colors",
                              active ? "bg-brand/10" : "hover:bg-muted/45",
                            )}
                          >
                            <LessonCompletionButton lessonId={lesson.id} completed={lesson.completed} />
                            <Link
                              href={`/lessons/${curriculumId}?lesson=${lesson.id}`}
                              scroll={false}
                              className={cn(
                                "min-w-0 flex-1 rounded-lg px-1 py-2 text-sm font-bold transition-colors",
                                active ? "text-brand" : "text-foreground",
                              )}
                            >
                              <span className="block truncate">{lesson.title}</span>
                            </Link>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
