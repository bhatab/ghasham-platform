"use client";

import { Atom, Calculator, Dna, FlaskConical, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";

import LatexText from "@/components/math/LatexText";
import { LessonPlayerPanel } from "@/components/lessons/LessonPlayerPanel";
import SelectMenu from "@/components/ui/SelectMenu";
import StableButtonContent from "@/components/ui/StableButtonContent";
import { cn } from "@/lib/utils";

type Subject = "math" | "physics" | "chemistry" | "biology";
type LessonOption = {
  id: string;
  title: string;
  sectionId: string;
  sectionTitle: string;
  curriculumId: string;
  curriculumName: string;
  subject: Subject;
};
type Video = { id: string; youtubeVideoId: string | null; provider?: string; mediaVideoId?: string | null; durationSeconds?: number | null; startSeconds?: number | null; endSeconds?: number | null; instructorId: string; instructorName: string; isDefault: boolean };

const subjectIcons = { math: Calculator, physics: Atom, chemistry: FlaskConical, biology: Dna } as const;
const subjectTone = {
  math: "bg-math/10 text-math border-math/20",
  physics: "bg-physics/10 text-physics border-physics/20",
  chemistry: "bg-chemistry/10 text-chemistry border-chemistry/20",
  biology: "bg-biology/10 text-biology border-biology/20",
} as const;

export default function ExplanationFinderClient({ lessons }: { lessons: LessonOption[] }) {
  const t = useTranslations("Tools.explanations");
  const [subject, setSubject] = useState<Subject | null>(null);
  const [curriculumId, setCurriculumId] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [lessonId, setLessonId] = useState("");
  const [questionNumber, setQuestionNumber] = useState("1");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ question: { id: string; prompt: string; number: number }; videos: Video[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const subjectLessons = useMemo(() => subject ? lessons.filter((lesson) => lesson.subject === subject) : [], [lessons, subject]);
  const curricula = useMemo(() => {
    const map = new Map<string, string>();
    for (const lesson of subjectLessons) map.set(lesson.curriculumId, lesson.curriculumName);
    return [...map.entries()].map(([id, name]) => ({ value: id, label: name }));
  }, [subjectLessons]);
  const sections = useMemo(() => {
    const map = new Map<string, string>();
    for (const lesson of subjectLessons) if (lesson.curriculumId === curriculumId) map.set(lesson.sectionId, lesson.sectionTitle);
    return [...map.entries()].map(([id, title]) => ({ value: id, label: title }));
  }, [curriculumId, subjectLessons]);
  const lessonOptions = useMemo(() => subjectLessons
    .filter((lesson) => lesson.curriculumId === curriculumId && lesson.sectionId === sectionId)
    .map((lesson) => ({ value: lesson.id, label: lesson.title })), [curriculumId, sectionId, subjectLessons]);

  const chooseSubject = (value: Subject) => {
    setSubject(value);
    setCurriculumId("");
    setSectionId("");
    setLessonId("");
    setResult(null);
    setError(null);
  };

  const find = async () => {
    const number = Math.trunc(Number(questionNumber));
    if (!lessonId || !Number.isFinite(number) || number < 1 || loading) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const response = await fetch(`/api/tools/explanations?lessonId=${encodeURIComponent(lessonId)}&number=${number}`, { cache: "no-store" });
      const payload = (await response.json().catch(() => ({}))) as { question?: { id: string; prompt: string; number: number }; videos?: Video[]; error?: string };
      if (!response.ok || !payload.question) {
        setError(payload.error === "QUESTION_NUMBER_NOT_FOUND" ? t("questionNotFound") : t("loadError"));
        return;
      }
      setResult({ question: payload.question, videos: payload.videos ?? [] });
    } catch {
      setError(t("loadError"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {(["math", "physics", "chemistry", "biology"] as Subject[]).map((key) => {
          const Icon = subjectIcons[key];
          const enabled = lessons.some((lesson) => lesson.subject === key);
          return (
            <button key={key} type="button" disabled={!enabled} onClick={() => chooseSubject(key)} className={cn("rounded-2xl border bg-card p-5 text-start shadow-sm transition hover:-translate-y-0.5 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-45", subject === key ? subjectTone[key] : "border-border")}>
              <span className={cn("grid size-11 place-items-center rounded-xl", subjectTone[key])}><Icon className="size-5" /></span>
              <h2 className="mt-4 text-base font-black">{t(`subjects.${key}`)}</h2>
            </button>
          );
        })}
      </div>

      {subject && (
        <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
          <div className="grid gap-3 p-4 sm:p-5 xl:grid-cols-[1fr_1fr_1.15fr_150px_auto] xl:items-end">
            <label className="grid gap-2 text-xs font-black text-muted-foreground">{t("curriculum")}
              <SelectMenu value={curriculumId} onValueChange={(value) => { setCurriculumId(value); setSectionId(""); setLessonId(""); setResult(null); }} options={curricula} placeholder={t("chooseCurriculum")} ariaLabel={t("curriculum")} />
            </label>
            <label className="grid gap-2 text-xs font-black text-muted-foreground">{t("section")}
              <SelectMenu value={sectionId} onValueChange={(value) => { setSectionId(value); setLessonId(""); setResult(null); }} options={sections} placeholder={t("chooseSection")} ariaLabel={t("section")} disabled={!curriculumId} />
            </label>
            <label className="grid gap-2 text-xs font-black text-muted-foreground">{t("lesson")}
              <SelectMenu value={lessonId} onValueChange={(value) => { setLessonId(value); setResult(null); }} options={lessonOptions} placeholder={t("chooseLesson")} ariaLabel={t("lesson")} disabled={!sectionId} />
            </label>
            <label className="grid gap-2 text-xs font-black text-muted-foreground">{t("questionNumber")}
              <input inputMode="numeric" value={questionNumber} onChange={(event) => setQuestionNumber(event.target.value.replace(/\D/g, "").slice(0, 4))} className="h-10 w-full rounded-xl border border-border bg-background px-3 text-sm font-black outline-none focus:border-brand" />
            </label>
            <button type="button" disabled={!lessonId || loading} onClick={() => void find()} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-brand px-5 text-sm font-black text-white transition hover:bg-brand-hover disabled:opacity-50">
              <StableButtonContent loading={loading}><Search className="size-4" />{t("find")}</StableButtonContent>
            </button>
          </div>
        </section>
      )}

      {error && <div className="rounded-2xl border border-amber-500/20 bg-amber-500/10 p-4 text-sm font-bold text-amber-800 dark:text-amber-200">{error}</div>}
      {result && (
        <section className="overflow-hidden rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
          <p className="mb-4 text-sm font-black"><LatexText text={result.question.prompt} /></p>
          {result.videos.length ? (
            <LessonPlayerPanel lessonId={`tool-question-${result.question.id}`} curriculumName={t("videoTitle")} sectionName="" lessonName="" videos={result.videos} initialWatchedSeconds={0} initiallyCompleted={false} trackProgress={false} showLessonTest={false} />
          ) : <div className="grid min-h-40 place-items-center rounded-2xl border border-dashed border-border text-sm font-bold text-muted-foreground">{t("noVideo")}</div>}
        </section>
      )}
    </div>
  );
}
