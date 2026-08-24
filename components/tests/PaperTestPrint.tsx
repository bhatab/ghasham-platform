"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Printer } from "lucide-react";

import LatexText from "@/components/math/LatexText";

type PaperQuestion = {
  id: string;
  position: number;
  prompt: string;
  options: string[];
  imageUrl: string | null;
};

type PaperTestData = {
  id: string;
  title: string;
  questionCount: number;
  selectedLessonCount: number;
  subjectNames: string[];
  durationSeconds: number | null;
  createdAt: string;
  questions: PaperQuestion[];
};

const QUESTIONS_PER_PAGE = 6;

function chunks<T>(items: T[], size: number) {
  const result: T[][] = [];
  for (let index = 0; index < items.length; index += size) result.push(items.slice(index, index + size));
  return result;
}

export default function PaperTestPrint({ test, locale }: { test: PaperTestData; locale: string }) {
  const isArabic = locale.toLowerCase().startsWith("ar");
  const answerLabels = isArabic ? ["أ", "ب", "ج", "د"] : ["A", "B", "C", "D"];
  const copy = isArabic ? { history: "سجل الاختبارات", print: "طباعة الاختبار", paperTest: "اختبار ورقي", count: "عدد الأسئلة", questions: "سؤال", duration: "المدة", noTime: "بدون وقت محدد", minute: "دقيقة", subjects: "المواد", multiple: "مواد متعددة", lessons: "عدد الدروس", lesson: "درس", created: "تاريخ الإنشاء", footer: "غشام — منصة تعليم ذاتي", sheet: "صفحة التظليل", soon: "قريبًا", sheetDesc: "سيتم تجهيز نموذج تظليل موحّد يدعم التصحيح الآلي وربط الإجابات بهذا الاختبار.", image: "صورة السؤال", logo: "غشام" } : { history: "Test history", print: "Print test", paperTest: "Paper test", count: "Questions", questions: "questions", duration: "Duration", noTime: "No time limit", minute: "minutes", subjects: "Subjects", multiple: "Multiple subjects", lessons: "Lessons", lesson: "lessons", created: "Created", footer: "Ghasham — Self-learning platform", sheet: "Answer sheet", soon: "Coming soon", sheetDesc: "A standardized answer sheet with automatic grading will be added later and linked to this test.", image: "Question image", logo: "Ghasham" };
  const formatDuration = (seconds: number | null) => { if (!seconds) return copy.noTime; const minutes = seconds / 60; return `${Number.isInteger(minutes) ? minutes : minutes.toFixed(1)} ${copy.minute}`; };
  const pages = chunks(test.questions, QUESTIONS_PER_PAGE);
  const date = new Intl.DateTimeFormat(isArabic ? "ar-SA-u-ca-gregory" : "en-GB", { day: "numeric", month: "long", year: "numeric" }).format(new Date(test.createdAt));

  return (
    <main className="min-h-dvh bg-slate-100 py-5 text-slate-950 print:bg-white print:py-0" dir={isArabic ? "rtl" : "ltr"}>
      <style>{`
        @page { size: A4; margin: 0; }
        @media print {
          html, body { background: white !important; }
          body { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
          .paper-toolbar { display: none !important; }
          .paper-sheet { box-shadow: none !important; margin: 0 !important; }
        }
        .paper-sheet { width: 210mm; min-height: 297mm; page-break-after: always; break-after: page; }
        .paper-sheet:last-child { page-break-after: auto; break-after: auto; }
        .paper-question { break-inside: avoid; page-break-inside: avoid; }
      `}</style>

      <div className="paper-toolbar sticky top-3 z-30 mx-auto mb-4 flex w-[min(210mm,calc(100%_-_24px))] items-center justify-between gap-3 rounded-2xl border border-border bg-background/95 p-3 shadow-lg backdrop-blur">
        <Link href="/tests/training/history" className="inline-flex h-10 items-center gap-2 rounded-xl border border-border px-4 text-sm font-black text-foreground transition hover:bg-muted"><ArrowRight className="size-4" />{copy.history}</Link>
        <button type="button" onClick={() => window.print()} className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand px-5 text-sm font-black text-white transition hover:bg-brand-hover"><Printer className="size-4" />{copy.print}</button>
      </div>

      <section className="paper-sheet mx-auto flex flex-col bg-white p-[18mm] shadow-xl">
        <div className="flex flex-1 flex-col items-center justify-center text-center">
          <Image src="https://ghasham1.cc/assets/logo-Chx_waP3.avif" alt={copy.logo} width={180} height={84} priority className="h-20 w-auto object-contain" />
          <p className="mt-8 text-lg font-black text-slate-500">{copy.paperTest}</p>
          <h1 className="mt-3 max-w-[150mm] text-3xl font-black leading-relaxed">{test.title}</h1>
          <div className="mt-10 grid w-full max-w-[150mm] grid-cols-2 gap-3 text-start">
            <CoverStat label={copy.count} value={`${test.questionCount} ${copy.questions}`} />
            <CoverStat label={copy.duration} value={formatDuration(test.durationSeconds)} />
            <CoverStat label={copy.subjects} value={test.subjectNames.join(isArabic ? "، " : ", ") || copy.multiple} />
            <CoverStat label={copy.lessons} value={`${test.selectedLessonCount} ${copy.lesson}`} />
          </div>
          <p className="mt-8 text-sm font-bold text-slate-500">{copy.created}: {date}</p>
        </div>
        <p className="text-center text-xs font-bold text-slate-400">{copy.footer}</p>
      </section>

      {pages.map((pageQuestions, pageIndex) => {
        const midpoint = Math.ceil(pageQuestions.length / 2);
        const rightColumn = pageQuestions.slice(0, midpoint);
        const leftColumn = pageQuestions.slice(midpoint);
        return (
          <section key={pageIndex} className="paper-sheet mx-auto flex flex-col bg-white px-[14mm] py-[10mm] shadow-xl">
            <PaperHeader title={test.title} />
            <div className="mt-5 grid flex-1 grid-cols-2 gap-x-8" dir={isArabic ? "rtl" : "ltr"}>
              <div className="grid content-start gap-6 border-l border-slate-200 pl-5">
                {rightColumn.map((question) => <PrintedQuestion key={question.id} question={question} answerLabels={answerLabels} imageLabel={copy.image} />)}
              </div>
              <div className="grid content-start gap-6 pr-1">
                {leftColumn.map((question) => <PrintedQuestion key={question.id} question={question} answerLabels={answerLabels} imageLabel={copy.image} />)}
              </div>
            </div>
            <PaperFooter page={pageIndex + 1} />
          </section>
        );
      })}

      <section className="paper-sheet mx-auto flex flex-col bg-white px-[18mm] py-[12mm] shadow-xl">
        <PaperHeader title={test.title} />
        <div className="flex flex-1 flex-col items-center justify-center text-center">
          <div className="grid size-20 place-items-center rounded-3xl bg-brand/10 text-brand"><Printer className="size-9" /></div>
          <h2 className="mt-6 text-2xl font-black">{copy.sheet}</h2>
          <p className="mt-3 text-base font-black text-brand">{copy.soon}</p>
          <p className="mt-3 max-w-md text-sm font-bold leading-7 text-slate-500">{copy.sheetDesc}</p>
        </div>
        <PaperFooter page={pages.length + 1} />
      </section>
    </main>
  );
}

function CoverStat({ label, value }: { label: string; value: string }) {
  return <div className="rounded-2xl border border-slate-200 p-4"><p className="text-xs font-black text-slate-500">{label}</p><p className="mt-1 text-base font-black text-slate-900">{value}</p></div>;
}

function PaperHeader({ title }: { title: string }) {
  return (
    <header className="flex h-12 items-center justify-between gap-5 border-b border-slate-300 pb-3" dir={isArabic ? "rtl" : "ltr"}>
      <Image src="https://ghasham1.cc/assets/logo-Chx_waP3.avif" alt={copy.logo} width={90} height={42} className="h-9 w-auto object-contain" />
      <p className="max-w-[120mm] truncate text-sm font-black text-slate-700">{title}</p>
    </header>
  );
}

function PaperFooter({ page }: { page: number }) {
  return <footer className="mt-5 border-t border-slate-200 pt-3 text-center text-xs font-black text-slate-400">{page}</footer>;
}

function PrintedQuestion({ question, answerLabels, imageLabel }: { question: PaperQuestion; answerLabels: string[]; imageLabel: string }) {
  return (
    <article className="paper-question text-sm">
      <div className="flex items-start gap-2 font-black leading-7">
        <span className="shrink-0">{question.position + 1}.</span>
        <LatexText text={question.prompt} />
      </div>
      {question.imageUrl && <Image src={question.imageUrl} alt={`${imageLabel} ${question.position + 1}`} width={280} height={180} unoptimized className="mx-auto mt-2 max-h-24 w-auto max-w-full object-contain" />}
      <div className="mt-3 grid gap-2">
        {question.options.map((option, index) => (
          <div key={index} className="flex items-start gap-2 leading-6">
            <span className="grid size-6 shrink-0 place-items-center rounded-full border border-slate-400 text-[11px] font-black">{answerLabels[index]}</span>
            <LatexText text={option} className="pt-0.5 font-bold" />
          </div>
        ))}
      </div>
    </article>
  );
}
