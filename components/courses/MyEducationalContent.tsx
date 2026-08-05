"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { BookLock, BookOpenText, Check, ShoppingCart } from "lucide-react";

import { selectActiveCourse } from "@/actions/courses";
import type { CourseAccessOption } from "@/lib/courses";
import { Button } from "@/components/ui/Button";

interface MyEducationalContentProps {
  courses: CourseAccessOption[];
  selectedCourseId: string | null;
  storeUrl: string;
  labels: {
    activeContent: string;
    availableContent: string;
    selected: string;
    switch: string;
    buy: string;
    noCourses: string;
  };
}

function getEducationalContentName(
  shortCode: string,
  t: ReturnType<typeof useTranslations>,
) {
  const normalized = shortCode.trim().toLowerCase();
  const match = /^([ea])([en])(\d{4})$/.exec(normalized);
  if (!match) return shortCode;

  const [, examType, sessionType, year] = match;
  const exam = examType === "e" ? t("saat") : t("tahsili");
  const prefix = t("bundleFor");
  const early = sessionType === "e" ? ` ${t("early")}` : "";

  return `${prefix} ${exam}${early} ${year}`;
}

export default function MyEducationalContent({
  courses,
  selectedCourseId,
  storeUrl,
  labels,
}: MyEducationalContentProps) {
  const t = useTranslations("MyContent");
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [errorCourseId, setErrorCourseId] = useState<string | null>(null);

  const switchCourse = (courseId: string) => {
    setErrorCourseId(null);
    startTransition(async () => {
      const result = await selectActiveCourse(courseId);
      if (!result.ok) {
        setErrorCourseId(courseId);
        return;
      }
      router.refresh();
    });
  };

  if (!courses.length) {
    return (
      <p className="rounded-2xl border border-dashed border-border p-6 text-sm text-muted-foreground">
        {labels.noCourses}
      </p>
    );
  }

  return (
    <div className="grid gap-8">
      <section className="grid gap-4">
        <h2 className="text-lg font-black text-foreground">
          {labels.activeContent}
        </h2>
        <div className="grid gap-4">
          {courses.map((course) => {
            const isSelected = selectedCourseId === course.id;

            return (
              <article
                key={course.id}
                className="flex flex-col gap-4 rounded-2xl border border-border/70 bg-card p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                      course.isActivated
                        ? "bg-brand/10 text-brand"
                        : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {course.isActivated ? (
                      <BookOpenText className="h-5 w-5" />
                    ) : (
                      <BookLock className="h-5 w-5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <h3 className="truncate font-bold text-foreground">
                      {getEducationalContentName(course.shortCode, t)}
                    </h3>
                    {errorCourseId === course.id && (
                      <p className="mt-1 text-xs font-semibold text-destructive">
                        {labels.availableContent}
                      </p>
                    )}
                  </div>
                </div>
                {course.isActivated ? (
                  <Button
                    type="button"
                    color={isSelected ? "brand" : "default"}
                    variant={isSelected ? "secondary" : "outline"}
                    disabled={isPending || isSelected}
                    onClick={() => switchCourse(course.id)}
                    className="self-end w-full sm:self-auto sm:w-auto"
                  >
                    {isSelected && <Check className="h-4 w-4" />}
                    {isSelected ? labels.selected : labels.switch}
                  </Button>
                ) : (
                  <Button
                    asChild
                    color="brand"
                    className="self-end w-full sm:self-auto sm:w-auto"
                  >
                    <a
                      href={storeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <ShoppingCart className="h-4 w-4" />
                      {labels.buy}
                    </a>
                  </Button>
                )}
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
