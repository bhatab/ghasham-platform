import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

function source(path: string) { return readFileSync(new URL(`../${path}`, import.meta.url), "utf8"); }

test("every requested-count custom test forces question and choice shuffling before selection", () => {
  const route = source("app/api/tests/training/route.ts");
  const builder = source("components/tests/TestBuilder.tsx");
  assert.match(route, /const explicitQuestionCount = body\.questionCount !== undefined/);
  assert.match(route, /const shuffleQuestions = explicitQuestionCount \|\| body\.shuffleQuestions === true/);
  assert.match(route, /const shuffleChoices = explicitQuestionCount \|\| body\.shuffleChoices === true/);
  assert.match(route, /const orderedPool = shuffleQuestions\s*\? shuffled\(pool\)/);
  assert.match(route, /const selectedQuestions = orderedPool\.slice\(0, questionCount\)/);
  assert.match(builder, /effectiveShuffleChoices = questionShuffleRequired \|\| shuffleChoices/);
  assert.match(builder, /questionCount: activeQuestionCountChoice === "all" \? undefined : resolvedQuestionCount/);
  assert.match(builder, /checked=\{effectiveShuffleChoices\}/);
  assert.match(builder, /disabled=\{questionShuffleRequired\}/);
});

test("quick repeated-mistake and lesson tests shuffle the complete eligible pool before slicing", () => {
  const route = source("app/api/tests/training/quick/route.ts");
  assert.match(route, /const selectedQuestions = shuffled\(pool\)\.slice\(0, Math\.min\(requestedCount, pool\.length\)\)/);
  assert.doesNotMatch(route, /mode === "repeated_mistakes" \? pool : shuffled\(pool\)/);
  assert.match(route, /choiceOrder: shuffled\(safeChoiceOrder\(\[0, 1, 2, 3\]\)\)/);
  assert.match(route, /mode === "lesson" \? 20 : TRAINING_TEST_MAX_QUESTIONS/);
});

test("retry tests already shuffle questions and choices", () => {
  const route = source("app/api/tests/training/[testId]/retries/route.ts");
  assert.match(route, /const ordered = shuffled\(items\)/);
  assert.match(route, /choiceOrder: shuffled\(safeChoiceOrder\(\[0, 1, 2, 3\]\)\)/);
});
