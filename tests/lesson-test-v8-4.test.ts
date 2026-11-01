import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

function source(path: string) { return readFileSync(new URL(`../${path}`, import.meta.url), "utf8"); }

test("lesson player creates a random lesson test capped at twenty questions", () => {
  const player = source("components/lessons/LessonPlayerPanel.tsx");
  const schema = source("features/test-prep/schemas/api.ts");
  const route = source("app/api/tests/training/quick/route.ts");
  assert.match(player, /mode: "lesson"/);
  assert.match(player, /lessonId: props\.lessonId/);
  assert.match(player, /count: 20/);
  assert.match(schema, /"lesson"/);
  assert.match(route, /mode === "lesson" \? 20/);
  assert.match(route, /findEquivalentLessonIds/);
  assert.match(route, /lessonId: \{ in: equivalentLessonIds \}/);
  assert.match(route, /generationMode:.*lesson_practice/);
});

test("lesson test can use questions from an explicitly linked copied curriculum", () => {
  const page = source("app/(site)/lessons/[curriculumId]/page.tsx");
  const player = source("components/lessons/LessonPlayerPanel.tsx");
  const sourceResolver = source("lib/lesson-question-source.ts");
  assert.match(page, /countEquivalentLessonQuestions\(selectedLesson\.id, selectedCourse\.id\)/);
  assert.match(page, /lessonTestAvailable=\{lessonTestAvailable\}/);
  assert.match(player, /disabled=\{creatingTest \|\| !lessonTestAvailable\}/);
  assert.match(sourceResolver, /lessonsSourceId/);
  assert.match(sourceResolver, /subject: context\.subject/);
  assert.match(sourceResolver, /title: context\.lessonTitle/);
  assert.match(sourceResolver, /title: context\.sectionTitle/);
  assert.doesNotMatch(player, /toast\.warning\(t\("lessonTestNoQuestions"\)\)/);
});

test("lesson and question explanation videos never autoplay", () => {
  const player = source("components/lessons/LessonPlayerPanel.tsx");
  assert.match(player, /autoplay: 0/);
  assert.match(player, /onReady:[\s\S]*player\.pauseVideo\(\)/);
  assert.doesNotMatch(player, /onReady:[\s\S]{0,500}playVideo\(\)/);
  assert.doesNotMatch(player, /onReady:[\s\S]{0,500}seekTo\(initialWatchedSeconds/);
  assert.match(player, /if \(!started && resumeAtRef\.current > 3\)/);
});
