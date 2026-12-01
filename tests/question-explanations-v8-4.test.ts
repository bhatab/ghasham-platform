import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

function source(path: string) { return readFileSync(new URL(`../${path}`, import.meta.url), "utf8"); }

test("question explanations support multiple teachers and reuse the lesson video player", () => {
  const schema = source("prisma/schema.prisma");
  const modal = source("components/tests/QuestionExplanationModal.tsx");
  const player = source("components/lessons/LessonPlayerPanel.tsx");
  const runner = source("components/tests/TrainingTestRunner.tsx");
  const api = source("app/api/tests/training/[testId]/questions/[questionId]/explanations/route.ts");
  assert.match(schema, /model PracticeQuestionExplanationVideo/);
  assert.match(schema, /@@unique\(\[questionId, instructorId\], map: "pqev_question_instructor_uq"\)/);
  assert.match(modal, /<Dialog open=\{open\} onOpenChange=\{onOpenChange\}/);
  assert.match(modal, /<DialogContent[\s\S]*showClose closeLabel=\{t\("closeExplanation"\)\}/);
  assert.doesNotMatch(modal, /createPortal|role="dialog"/);
  assert.match(modal, /open && \(videos === null/);
  assert.match(modal, /<LessonPlayerPanel/);
  assert.match(modal, /trackProgress=\{false\}/);
  assert.match(modal, /showLessonTest=\{false\}/);
  assert.match(source("components/ui/Dialog.tsx"), /admin-modal/);
  assert.match(source("styles/admin.css"), /\.admin-modal\[open\][\s\S]*admin-modal-in/);
  assert.match(player, /trackProgress\?: boolean/);
  assert.match(api, /explanationVideos/);
  assert.match(api, /instructor: \{ select: \{ name: true \} \}/);
  assert.match(runner, /disabled=\{!currentQuestion\?\.hasExplanation\}/);
});

test("admin question bank can assign a YouTube explanation per teacher", () => {
  const page = source("app/admin/(panel)/courses/[courseId]/test-bank/page.tsx");
  const actions = source("actions/admin/test-questions.ts");
  assert.match(page, /teacherVideo_\$\{instructor\.id\}/);
  assert.match(page, /questionTeacherExplanations/);
  assert.match(actions, /teacherExplanationPayload/);
  assert.match(actions, /explanationVideos: \{ create: teacherVideos \}/);
});


test("legacy single-video explanation storage is removed", () => {
  const schema = source("prisma/schema.prisma");
  const api = source("app/api/tests/training/[testId]/questions/[questionId]/explanations/route.ts");
  const actions = source("actions/admin/test-questions.ts");
  const page = source("app/admin/(panel)/courses/[courseId]/test-bank/page.tsx");
  assert.doesNotMatch(schema, /explanationYoutubeVideoId/);
  assert.doesNotMatch(api, /explanationYoutubeVideoId|legacy-/);
  assert.doesNotMatch(actions, /formData\.get\("youtube"\)|explanationYoutubeVideoId/);
  assert.doesNotMatch(page, /explanationYoutubeVideoId|name="youtube"/);
});
