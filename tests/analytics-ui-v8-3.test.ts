import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

function source(path: string) {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

test("detailed analytics uses selected course implicitly and starts with no content or subject selected", () => {
  const page = source("app/(site)/analytics/page.tsx");
  const selectors = source("components/tests/AnalyticsDetailSelectors.tsx");
  const ar = JSON.parse(source("messages/ar.json"));
  const en = JSON.parse(source("messages/en.json"));
  assert.match(page, /getTestPrepContentGroups\(selectedCourse\?\.id \?\? null\)/);
  assert.match(page, /query\.content/);
  assert.match(page, /query\.detailSubject/);
  assert.doesNotMatch(page, /query\.course/);
  assert.doesNotMatch(page, /query\.curriculum/);
  assert.match(selectors, /placeholder=\{contentLabel\}/);
  assert.match(selectors, /disabled=\{!selectedContent\}/);
  assert.equal(ar.Analytics.contentFilter, "اختر المحتوى");
  assert.equal(en.Analytics.contentFilter, "Choose content");
});

test("analytics exposes only summary detailed analysis and repeated mistakes tabs", () => {
  const page = source("app/(site)/analytics/page.tsx");
  const ar = JSON.parse(source("messages/ar.json"));
  const en = JSON.parse(source("messages/en.json"));
  assert.match(page, /type AnalyticsTab = "overview" \| "details" \| "mistakes"/);
  assert.match(page, /\["overview", "details", "mistakes"\]/);
  assert.doesNotMatch(page, /AnalyticsLessonFilters/);
  assert.equal(ar.Analytics.tabs.subjects, undefined);
  assert.equal(en.Analytics.tabs.subjects, undefined);
});

test("repeated mistakes have one toolbar with filters test action and per-question solution reveal", () => {
  const repeated = source("components/tests/AnalyticsRepeatedMistakes.tsx");
  assert.match(repeated, /<AnalyticsRepeatedTestButton/);
  assert.match(repeated, /SelectMenu<SubjectFilter>/);
  assert.match(repeated, /sectionFilter/);
  assert.doesNotMatch(repeated, /<Search/);
  assert.match(repeated, /showSolution/);
  assert.match(repeated, /hideSolution/);
  assert.match(repeated, /correctOption/);
});
