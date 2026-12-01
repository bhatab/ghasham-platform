"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { BookLock, BookOpenText, Check, ShoppingCart } from "lucide-react";

import { selectActiveCourse } from "@/actions/courses";
import type { CourseAccessOption } from "@/lib/courses";
import { Button } from "@/components/ui/button";
import StableButtonContent from "@/components/ui/StableButtonContent";
import CourseExamDateDialog from "@/components/courses/CourseExamDateDialog";
import { getCourseDisplayName } from "@/lib/course-code";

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

export default function MyEducationalContent({
  courses,
  selectedCourseId,
  storeUrl,
  labels,
}: MyEducationalContentProps) {
  const t = useTranslations("MyContent");
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [pendingCourseId, setPendingCourseId] = useState<string | null>(null);
  const [errorCourseId, setErrorCourseId] = useState<string | null>(null);

  const switchCourse = (courseId: string) => {
    setErrorCourseId(null);
    setPendingCourseId(courseId);
    startTransition(async () => {
      const result = await selectActiveCourse(courseId);
      setPendingCourseId(null);
      if (!result.ok) {
        setErrorCourseId(courseId);
        return;
      }
      router.refresh();
    });
  };

  if (!courses.length) {
    return (
      <div className="rounded-2xl border border-dashed border-border p-6 text-center">
        <p className="text-sm text-muted-foreground">{labels.noCourses}</p>
        <a href={storeUrl} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex rounded-xl bg-brand px-5 py-2.5 text-sm font-black text-white">{labels.buy}</a>
      </div>
    );
  }

  return (
    <div className="grid gap-8">
      <section className="grid gap-4">
        <h2 className="text-lg font-black text-foreground">{labels.activeContent}</h2>
        <div className="grid gap-4">
          {courses.map((course) => {
            const isSelected = selectedCourseId === course.id;
            const displayName = getCourseDisplayName(course.shortCode, (key) => t(key));
            const switching = isPending && pendingCourseId === course.id;

            return (
              <article
                key={course.id}
                className="flex flex-col gap-4 rounded-2xl border border-border/70 bg-card p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                      course.isActivated ? "bg-brand/10 text-brand" : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {course.isActivated ? <BookOpenText className="h-5 w-5" /> : <BookLock className="h-5 w-5" />}
                  </div>
                  <div className="min-w-0">
                    <h3 className="truncate font-bold text-foreground">{displayName}</h3>
                    {errorCourseId === course.id && (
                      <p className="mt-1 text-xs font-semibold text-destructive">{labels.availableContent}</p>
                    )}
                  </div>
                </div>

                {course.isActivated ? (
                  <div className="flex w-full items-center justify-end gap-2 sm:w-auto">
                    <CourseExamDateDialog course={course} displayName={displayName} />
                    <Button
                      type="button"
                      color={isSelected ? "brand" : "default"}
                      variant={isSelected ? "secondary" : "outline"}
                      disabled={isPending || isSelected}
                      onClick={() => switchCourse(course.id)}
                      className="min-w-24 flex-1 sm:flex-none"
                    >
                      <StableButtonContent loading={switching}>
                        {isSelected && <Check className="h-4 w-4" />}
                        <span>{isSelected ? labels.selected : labels.switch}</span>
                      </StableButtonContent>
                    </Button>
                  </div>
                ) : (
                  <Button asChild color="brand" className="self-end w-full sm:self-auto sm:w-auto">
                    <a href={storeUrl} target="_blank" rel="noopener noreferrer">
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
