import type { ReactNode } from "react";
import Link from "next/link";
import { Eye, EyeOff, FileImage, FileQuestion, Pencil, PlayCircle, Plus, Trash2 } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import {
  createPracticeQuestion,
  deletePracticeQuestion,
  setPracticeQuestionActive,
  updatePracticeQuestion,
} from "@/actions/admin/test-questions";
import { AdminBackButton } from "@/components/admin/AdminBackButton";
import { AdminModal } from "@/components/admin/AdminModal";
import { AdminPagination } from "@/components/admin/AdminPagination";
import { AdminSelectField } from "@/components/admin/AdminSelectField";
import { HoldToConfirmButton } from "@/components/admin/HoldToConfirmButton";
import { PageHeader } from "@/components/admin/PageHeader";
import { PermissionGuard } from "@/components/admin/PermissionGuard";
import { QuestionImagePicker } from "@/components/admin/QuestionImagePicker";
import { PracticeQuestionForm } from "@/components/admin/PracticeQuestionForm";
import { Button } from "@/components/ui/Button";
import { TiptapQuestionTextEditor } from "@/components/admin/TiptapQuestionTextEditor";
import { QuestionEditorTabs } from "@/components/admin/QuestionEditorTabs";
import { QuestionContent } from "@/components/questions/QuestionContent";
import { WordQuestionImporter } from "@/components/admin/WordQuestionImporter";
import { requireAdminCourseAccess } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { getAdminMetadata } from "@/lib/seo";

export async function generateMetadata() { return getAdminMetadata("testQuestionBank"); }

type Translator = Awaited<ReturnType<typeof getTranslations>>;
type QuestionRow = {
  id: string;
  prompt: string;
  promptContent: unknown;
  optionA: string;
  optionAContent: unknown;
  optionB: string;
  optionBContent: unknown;
  optionC: string;
  optionCContent: unknown;
  optionD: string;
  optionDContent: unknown;
  correctOption: number;
  imageFileName: string | null;
  explanationVideos: Array<{ instructorId: string; youtubeVideoId: string | null; lessonVideoId: string | null; startSeconds: number | null; endSeconds: number | null }>;
  difficulty: "easy" | "medium" | "hard";
  isActive: boolean;
  _count: { testItems: number };
};
type InstructorRow = { id: string; name: string; subject: "math" | "physics" | "chemistry" | "biology" | null };
type LessonVideoOption = { id: string; instructorId: string; durationSeconds: number | null };

const QUESTION_PAGE_SIZE = 20;

export default async function TestQuestionBankPage({
  params,
  searchParams,
}: {
  params: Promise<{ courseId: string; curriculumId: string }>;
  searchParams: Promise<{ lesson?: string; questionPage?: string }>;
}) {
  const { courseId, curriculumId } = await params;
  const resolvedSearchParams = await searchParams;
  await requireAdminCourseAccess(courseId, { permission: "COURSES_VIEW" });
  const requestedQuestionPage = Number.parseInt(resolvedSearchParams.questionPage ?? "1", 10);
  const questionPage = Number.isFinite(requestedQuestionPage) && requestedQuestionPage > 0 ? requestedQuestionPage : 1;

  const [t, curricula, instructors, totalQuestions] = await Promise.all([
    getTranslations("Admin"),
    prisma.curriculum.findMany({
      where: { id: curriculumId, courseId, hasLessons: true, hasOnlineTests: true },
      orderBy: [{ sortOrder: "asc" }, { subject: "asc" }],
      select: {
        id: true,
        name: true,
        subject: true,
        sections: {
          orderBy: { sortOrder: "asc" },
          select: {
            id: true,
            title: true,
            lessons: {
              orderBy: { sortOrder: "asc" },
              select: {
                id: true,
                title: true,
                _count: { select: { practiceQuestions: true } },
                videos: {
                  where: { provider: "opencast", status: "ready", approvedAt: { not: null }, opencastEventId: { not: null } },
                  select: { id: true, instructorId: true, durationSeconds: true },
                },
              },
            },
          },
        },
      },
    }),
    prisma.instructor.findMany({
      where: { courseId, isActive: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true, subject: true },
      take: 200,
    }),
    prisma.practiceQuestion.count({ where: { lesson: { section: { curriculumId } } } }),
  ]);

  if (curricula.length === 0) notFound();

  const lessonContext = new Map<string, { subject: "math" | "physics" | "chemistry" | "biology"; title: string; videos: LessonVideoOption[] }>();
  for (const curriculum of curricula) {
    for (const section of curriculum.sections) {
      for (const lesson of section.lessons) lessonContext.set(lesson.id, { subject: curriculum.subject, title: lesson.title, videos: lesson.videos });
    }
  }
  const selectedLessonId = resolvedSearchParams.lesson && lessonContext.has(resolvedSearchParams.lesson) ? resolvedSearchParams.lesson : null;
  const selectedLesson = selectedLessonId ? lessonContext.get(selectedLessonId) ?? null : null;
  const importLessons = curricula.flatMap((curriculum) => curriculum.sections.flatMap((section) => section.lessons.map((lesson) => ({ id: lesson.id, label: lesson.title, group: `${t(curriculum.subject)} · ${curriculum.name} · ${section.title}` }))));

  const [selectedQuestions, selectedQuestionCount] = selectedLessonId
    ? await Promise.all([
        prisma.practiceQuestion.findMany({
          where: { lessonId: selectedLessonId },
          orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }, { id: "asc" }],
          skip: (questionPage - 1) * QUESTION_PAGE_SIZE,
          take: QUESTION_PAGE_SIZE,
          select: {
            id: true,
            prompt: true,
            promptContent: true,
            optionA: true,
            optionAContent: true,
            optionB: true,
            optionBContent: true,
            optionC: true,
            optionCContent: true,
            optionD: true,
            optionDContent: true,
            correctOption: true,
            imageFileName: true,
            explanationVideos: { select: { instructorId: true, youtubeVideoId: true, lessonVideoId: true, startSeconds: true, endSeconds: true } },
            difficulty: true,
            isActive: true,
            _count: { select: { testItems: true } },
          },
        }),
        prisma.practiceQuestion.count({ where: { lessonId: selectedLessonId } }),
      ])
    : [[], 0];

  const selectedInstructors = selectedLesson
    ? instructors.filter((item) => item.subject === null || item.subject === selectedLesson.subject) as InstructorRow[]
    : [];

  return (
    <div className="space-y-6">
      <PageHeader title={curricula[0] ? `${curricula[0].name}: ${t(curricula[0].subject)}` : t("testQuestionBank")} actions={<div className="flex flex-wrap items-center gap-2"><PermissionGuard permission="COURSES_EDIT"><WordQuestionImporter lessons={importLessons} defaultLessonId={selectedLessonId ?? undefined} labels={wordImportLabels(t)} /></PermissionGuard><AdminBackButton href={`/admin/courses/${courseId}/test-bank`} label={t("backToTestBank")} /></div>} />
      <div className="rounded-2xl border border-border bg-card p-4 text-sm font-bold text-muted-foreground shadow-sm">
        {t("testQuestionBankHint", { count: totalQuestions })}
      </div>

      <div className="space-y-5">
        {curricula.map((curriculum) => (
          <section key={curriculum.id} className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
            <div className="border-b border-border bg-muted/20 px-4 py-3 sm:px-5">
              <h2 className="text-base font-black text-foreground">{t(curriculum.subject)} · {curriculum.name}</h2>
            </div>
            <div className="divide-y divide-border">
              {curriculum.sections.flatMap((section) => section.lessons.map((lesson) => ({ section, lesson }))).map(({ section, lesson }) => {
                const isSelected = selectedLessonId === lesson.id;
                const lessonInstructors = instructors.filter((item) => item.subject === null || item.subject === curriculum.subject) as InstructorRow[];
                return (
                  <article key={lesson.id} id={`lesson-${lesson.id}`} className="scroll-mt-24">
                    <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-black">{lesson.title}</p>
                        <p className="mt-1 text-xs font-bold text-muted-foreground">{section.title} · {t("practiceQuestionsCount", { count: lesson._count.practiceQuestions })}</p>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <Button asChild size="sm" variant={isSelected ? "outline" : "ghost"}>
                          <Link href={isSelected ? `?` : `?lesson=${encodeURIComponent(lesson.id)}&questionPage=1#lesson-${encodeURIComponent(lesson.id)}`}>
                            {isSelected ? t("closePracticeQuestions") : t("managePracticeQuestions")}
                          </Link>
                        </Button>
                        <PermissionGuard permission="COURSES_EDIT">
                          <QuestionModal t={t} lessonId={lesson.id} instructors={lessonInstructors} lessonVideos={lesson.videos} title={t("addPracticeQuestion")} trigger={<Button size="sm" color="brand"><Plus className="size-4" />{t("addPracticeQuestion")}</Button>} />
                        </PermissionGuard>
                      </div>
                    </div>

                    {isSelected && (
                      <div className="border-t border-border bg-muted/10 p-3 sm:p-4">
                        <div className="grid gap-3">
                          {selectedQuestions.map((question, index) => (
                            <QuestionCard key={question.id} question={question as QuestionRow} index={(questionPage - 1) * QUESTION_PAGE_SIZE + index} t={t} instructors={selectedInstructors} lessonId={selectedLessonId!} lessonVideos={selectedLesson?.videos ?? []} />
                          ))}
                          {selectedQuestions.length === 0 && <div className="rounded-xl border border-dashed border-border bg-card p-6 text-center text-sm font-bold text-muted-foreground">{t("noPracticeQuestions")}</div>}
                        </div>
                        <div className="mt-4">
                          <AdminPagination
                            page={questionPage}
                            totalPages={Math.max(1, Math.ceil(selectedQuestionCount / QUESTION_PAGE_SIZE))}
                            previousLabel={t("previous")}
                            nextLabel={t("next")}
                            ariaLabel={t("practiceQuestionsPagination")}
                            baseQuery={new URLSearchParams({ lesson: lesson.id })}
                            pageParam="questionPage"
                          />
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

function wordImportLabels(t: Translator) {
  return {
    title: t("wordQuestionImport"), chooseFile: t("wordChooseFile"), localNotice: t("wordImportLocalNotice"), loading: t("wordImportLoading"),
    page: t("wordImportPage"), nextPage: t("wordImportNextPage"), previousPage: t("wordImportPreviousPage"), skipPage: t("wordImportSkipPage"),
    selectAnswers: t("wordImportSelectAnswers"), selectKey: t("wordImportSelectKey"), backToQuestions: t("wordImportBackToQuestions"),
    questionCell: t("wordImportQuestionCell"), answerA: t("wordImportAnswerA"), answerB: t("wordImportAnswerB"), answerC: t("wordImportAnswerC"), answerD: t("wordImportAnswerD"),
    answerKeyHint: t("wordImportAnswerKeyHint"), selectedCells: t("wordImportSelectedCells"), review: t("wordImportReview"), importQuestions: t("wordImportSubmit"),
    importing: t("wordImportSaving"), imported: t("wordImportDone"), cancel: t("cancel"), confirmRemove: t("wordImportConfirmRemove"), emptyPage: t("wordImportEmptyPage"),
    invalidDocument: t("wordImportInvalidDocument"), invalidKey: t("wordImportInvalidKey"), error: t("wordImportError"), question: t("wordImportQuestionNumber"),
    imageConversionError: t("wordImportImageConversionError"), unsupportedContent: t("wordImportUnsupportedContent"), chooseLesson: t("chooseDestinationLesson"),
    destinationLesson: t("destinationLesson"), searchLessons: t("searchLessons"), noLessons: t("noMatchingLessons"), selectedDestination: t("selectedDestination"),
    distributionMode: t("wordImportDistributionMode"), oneFilePerLesson: t("wordImportOneFilePerLesson"), sharedFile: t("wordImportSharedFile"),
    oneFilePerLessonHint: t("wordImportOneFilePerLessonHint"), sharedFileHint: t("wordImportSharedFileHint"), assignedLesson: t("wordImportAssignedLesson"),
    confirmSwitchFile: t("wordImportConfirmSwitchFile"), tooManyFiles: t("wordImportTooManyFiles"), batchTooLarge: t("wordImportBatchTooLarge"),
    nextFile: t("wordImportNextFile"), addinExportLabel: t("wordImportAddinExportLabel"), addinExportHint: t("wordImportAddinExportHint"), invalidExport: t("wordImportInvalidExport"),
  };
}

function QuestionCard({ question, index, t, instructors, lessonId, lessonVideos }: { question: QuestionRow; index: number; t: Translator; instructors: InstructorRow[]; lessonId: string; lessonVideos: LessonVideoOption[] }) {
  const options = [question.optionA, question.optionB, question.optionC, question.optionD];
  return (
    <article className={`rounded-2xl border bg-card p-4 ${question.isActive ? "border-border" : "border-border opacity-60"}`}>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-black text-muted-foreground">
            <span className="rounded-full bg-brand/10 px-2.5 py-1 text-brand">#{index + 1}</span>
            <span>{t(`questionDifficulty.${question.difficulty}`)}</span>
            {question.imageFileName && <span className="inline-flex items-center gap-1"><FileImage className="size-3.5" />{t("questionHasImage")}</span>}
            {question.explanationVideos.length > 0 && <span className="inline-flex items-center gap-1"><PlayCircle className="size-3.5" />{t("questionHasExplanation")}</span>}
            {question._count.testItems > 0 && <span>{t("usedInTests", { count: question._count.testItems })}</span>}
          </div>
          <div className="mt-3 text-sm font-black leading-7"><QuestionContent content={question.promptContent} fallbackText={question.prompt} /></div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {options.map((option, optionIndex) => <div key={optionIndex} className={`rounded-xl border px-3 py-2 text-xs font-bold ${question.correctOption === optionIndex ? "border-success/30 bg-success/10 text-success" : "border-border bg-background"}`}><span className="me-2 font-black">{String.fromCharCode(65 + optionIndex)}.</span><QuestionContent content={[question.optionAContent, question.optionBContent, question.optionCContent, question.optionDContent][optionIndex]} fallbackText={option} /></div>)}
          </div>
        </div>

        <PermissionGuard permission="COURSES_EDIT">
          <div className="flex shrink-0 items-center gap-1">
            <QuestionModal t={t} lessonId={lessonId} question={question} instructors={instructors} lessonVideos={lessonVideos} title={t("editPracticeQuestion")} trigger={<Button size="icon-sm" variant="ghost" title={t("editLabel")}><Pencil className="size-4" /></Button>} />
            <form action={setPracticeQuestionActive}><input type="hidden" name="questionId" value={question.id} /><input type="hidden" name="active" value={question.isActive ? "false" : "true"} /><Button type="submit" size="icon-sm" variant="ghost" title={question.isActive ? t("hideQuestion") : t("showQuestion")}>{question.isActive ? <EyeOff className="size-4" /> : <Eye className="size-4" />}</Button></form>
            <AdminModal title={t("deletePracticeQuestion")} size="md" trigger={<Button size="icon-sm" variant="ghost" color="destructive"><Trash2 className="size-4" /></Button>}>
              <form action={deletePracticeQuestion} className="grid gap-4"><input type="hidden" name="questionId" value={question.id} /><p className="text-sm leading-6 text-muted-foreground">{question._count.testItems ? t("retireQuestionWarning") : t("deletePracticeQuestionWarning")}</p><HoldToConfirmButton label={t("holdToDelete")} holdingLabel={t("keepHolding")} /></form>
            </AdminModal>
          </div>
        </PermissionGuard>
      </div>
    </article>
  );
}

function QuestionModal({ t, lessonId, question, instructors, lessonVideos, title, trigger }: { t: Translator; lessonId?: string; question?: QuestionRow; instructors: InstructorRow[]; lessonVideos: LessonVideoOption[]; title: string; trigger: ReactNode }) {
  const action = question ? updatePracticeQuestion : createPracticeQuestion;
  const options = question ? [question.optionA, question.optionB, question.optionC, question.optionD] : ["", "", "", ""];
  const optionsContent = question ? [question.optionAContent, question.optionBContent, question.optionCContent, question.optionDContent] : [null, null, null, null];
  return (
    <AdminModal title={title} size="xl" trigger={trigger} closeOnInteractOutside={false} autoCloseOnSubmit={false}>
      <PracticeQuestionForm action={action} failureMessage={t("questionSaveFailure")}>
        {lessonId && <input type="hidden" name="lessonId" value={lessonId} />}
        {question && <input type="hidden" name="questionId" value={question.id} />}
        <QuestionEditorTabs overview={t("questionEditorOverview")} tabs={[
          { id: "prompt", label: t("questionEditorTabs.prompt"), content: <TiptapQuestionTextEditor name="prompt" label={t("questionPrompt")} value={question?.prompt ?? ""} content={question?.promptContent} hint={t("latexQuestionHint")} insertEquationLabel={t("insertEquation")} insertImageLabel={t("insertInlineImage")} previewLabel={t("questionPreview")} maxLength={20000} rows={8} toolbarLabels={questionToolbarLabels(t)} /> },
          ...options.map((option, index) => {
            const letter = String.fromCharCode(65 + index);
            const displayLetter = Array.from(t(`questionEditorTabs.option${letter}`)).at(-1) ?? letter;
            return { id: `option-${letter}`, label: t(`questionEditorTabs.option${letter}`), content: <TiptapQuestionTextEditor name={`option${letter}`} label={t("questionOption", { letter: displayLetter })} value={option} content={optionsContent[index]} hint={t("latexQuestionHint")} insertEquationLabel={t("insertEquation")} insertImageLabel={t("insertInlineImage")} previewLabel={t("questionPreview")} maxLength={10000} rows={7} toolbarLabels={questionToolbarLabels(t)} /> };
          }),
          { id: "settings", label: t("questionEditorTabs.settings"), content: <div className="grid gap-5">
            <fieldset className="grid gap-3"><legend className="mb-1 text-sm font-bold">{t("correctOption")}</legend><div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{[0, 1, 2, 3].map((index) => { const letter = String.fromCharCode(65 + index); const displayLetter = Array.from(t(`questionEditorTabs.option${letter}`)).at(-1) ?? letter; return <label key={index} className="flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border border-border bg-background px-4 py-3 text-sm font-bold has-[:checked]:border-brand has-[:checked]:bg-brand/5"><input type="radio" name="correctOption" value={index} defaultChecked={(question?.correctOption ?? 0) === index} className="accent-brand" /><span className="grid size-7 place-items-center rounded-lg bg-muted font-black">{displayLetter}</span>{t("questionOption", { letter: displayLetter })}</label>; })}</div></fieldset>
            <AdminSelectField name="difficulty" label={t("questionDifficultyLabel")} defaultValue={question?.difficulty ?? "medium"} options={[{ value: "easy", label: t("questionDifficulty.easy") }, { value: "medium", label: t("questionDifficulty.medium") }, { value: "hard", label: t("questionDifficulty.hard") }]} className="max-w-sm" />
            <QuestionImagePicker name="image" label={t("questionImage")} hint={t("questionImageHint")} currentFileName={question?.imageFileName} removeLabel={t("removeCurrentImage")} errors={{ invalid: t("questionImageInvalid"), tooLarge: t("questionImageTooLarge") }} />
            {instructors.length > 0 && <div className="grid gap-3 rounded-2xl border border-border bg-muted/15 p-4"><div><p className="text-sm font-black">{t("questionTeacherExplanations")}</p><p className="mt-1 text-xs font-semibold text-muted-foreground">{t("questionTeacherExplanationsHint")}</p></div><div className="grid gap-3 sm:grid-cols-2">{instructors.map((instructor) => {
              const explanation = question?.explanationVideos.find((video) => video.instructorId === instructor.id);
              const availableVideos = lessonVideos.filter((video) => video.instructorId === instructor.id);
              return <div key={instructor.id} className="grid content-start gap-2 rounded-xl border border-border bg-card p-3 text-sm font-bold">
                <span>{instructor.name}</span>
                <input name={`teacherVideo_${instructor.id}`} maxLength={500} defaultValue={explanation?.youtubeVideoId ?? ""} placeholder="https://youtu.be/..." aria-label={`${instructor.name} YouTube URL`} />
                <select name={`teacherLessonVideo_${instructor.id}`} defaultValue={explanation?.lessonVideoId ?? ""} className="h-10 rounded-xl border border-border bg-background px-3 text-xs font-semibold">
                  <option value="">يوتيوب أو بدون شرح زمني</option>
                  {availableVideos.map((video) => <option key={video.id} value={video.id}>فيديو الدرس{video.durationSeconds ? ` · ${Math.floor(video.durationSeconds / 60)}:${String(Math.floor(video.durationSeconds % 60)).padStart(2, "0")}` : ""}</option>)}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <label className="grid gap-1 text-[11px] text-muted-foreground">من الثانية<input name={`teacherStart_${instructor.id}`} type="number" min="0" step="0.1" defaultValue={explanation?.startSeconds ?? ""} className="h-9 rounded-lg border border-border bg-background px-2 text-sm text-foreground" /></label>
                  <label className="grid gap-1 text-[11px] text-muted-foreground">إلى الثانية<input name={`teacherEnd_${instructor.id}`} type="number" min="0" step="0.1" defaultValue={explanation?.endSeconds ?? ""} className="h-9 rounded-lg border border-border bg-background px-2 text-sm text-foreground" /></label>
                </div>
              </div>;
            })}</div></div>}
          </div> },
        ]} />
        <Button type="submit" color="brand"><FileQuestion className="size-4" />{question ? t("saveChanges") : t("addPracticeQuestion")}</Button>
      </PracticeQuestionForm>
    </AdminModal>
  );
}

function questionToolbarLabels(t: Translator) {
  return { bold: t("questionEditorToolbar.bold"), italic: t("questionEditorToolbar.italic"), underline: t("questionEditorToolbar.underline"), undo: t("questionEditorToolbar.undo"), redo: t("questionEditorToolbar.redo"), bullets: t("questionEditorToolbar.bullets"), numberedList: t("questionEditorToolbar.numberedList"), subscript: t("questionEditorToolbar.subscript"), superscript: t("questionEditorToolbar.superscript"), fraction: t("questionEditorToolbar.fraction"), squareRoot: t("questionEditorToolbar.squareRoot"), logarithm: t("questionEditorToolbar.logarithm"), matrix: t("questionEditorToolbar.matrix"), equationPlaceholder: t("questionEditorToolbar.equationPlaceholder"), displayEquation: t("questionEditorToolbar.displayEquation"), mathTab: t("questionEditorToolbar.mathTab"), chemistryTab: t("questionEditorToolbar.chemistryTab"), physicsTab: t("questionEditorToolbar.physicsTab"), numerator: t("questionEditorToolbar.numerator"), denominator: t("questionEditorToolbar.denominator"), radicand: t("questionEditorToolbar.radicand"), logBase: t("questionEditorToolbar.logBase"), logArgument: t("questionEditorToolbar.logArgument"), matrixCell: t("questionEditorToolbar.matrixCell"), commonSymbols: t("questionEditorToolbar.commonSymbols"), chemistrySymbols: t("questionEditorToolbar.chemistrySymbols"), physicsSymbols: t("questionEditorToolbar.physicsSymbols"), direction: t("questionEditorToolbar.direction"), mathUnavailable: t("questionEditorToolbar.mathUnavailable"), convertImageToEquation: t("questionEditorToolbar.convertImageToEquation"), textTools: t("questionEditorToolbar.textTools"), listTools: t("questionEditorToolbar.listTools"), insertTools: t("questionEditorToolbar.insertTools"), readyStructures: t("questionEditorToolbar.readyStructures"), previewSection: t("questionEditorToolbar.previewSection"), insertTable: t("questionEditorToolbar.insertTable"), addTableRow: t("questionEditorToolbar.addTableRow"), addTableColumn: t("questionEditorToolbar.addTableColumn"), deleteTableRow: t("questionEditorToolbar.deleteTableRow"), deleteTableColumn: t("questionEditorToolbar.deleteTableColumn") };
}
