import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

function source(path: string) {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

test("overview removes analyzed-answer noise and ranks subjects with five strong and weak lessons", () => {
  const page = source("app/(site)/analytics/page.tsx");
  assert.doesNotMatch(page, /questionsAnswered/);
  assert.doesNotMatch(page, /periodDescription/);
  assert.match(page, /subjectRanking/);
  assert.match(page, /analytics\.strengths\.slice\(0, 5\)/);
  assert.match(page, /analytics\.focusLessons\.slice\(0, 5\)/);
  assert.match(page, /avgTime/);
});

test("lesson performance tab was removed in favor of focused analytics", () => {
  const page = source("app/(site)/analytics/page.tsx");
  assert.doesNotMatch(page, /tab === "subjects"/);
  assert.doesNotMatch(page, /AnalyticsLessonFilters/);
});
test("details tab chooses curriculum content and subject then shows sections and lessons", () => {
  const page = source("app/(site)/analytics/page.tsx");
  const selectors = source("components/tests/AnalyticsDetailSelectors.tsx");
  assert.match(page, /tab === "details"/);
  assert.match(page, /selectedCurriculum\.sections\.map/);
  assert.match(page, /section\.lessons\.map/);
  assert.match(selectors, /tab: "details"/);
  assert.match(selectors, /content:/);
  assert.match(selectors, /detailSubject:/);
});

test("repeated mistakes reuse review-box question card patterns with repetition count instead of delete", () => {
  const component = source("components/tests/AnalyticsRepeatedMistakes.tsx");
  assert.match(component, /LatexText/);
  assert.match(component, /SelectMenu/);
  assert.match(component, /optionLetters/);
  assert.match(component, /wrongTimes/);
  assert.match(component, /imageUrl/);
  assert.doesNotMatch(component, /Trash2/);
  assert.doesNotMatch(component, /DELETE/);
  assert.match(component, /showSolution/);
  assert.match(component, /correctOption/);
});
