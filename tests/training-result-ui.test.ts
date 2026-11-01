import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

function source(path: string) {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

test("training result uses fixed useful grade bands and celebrates very-good-or-better", () => {
  const result = source("features/test-prep/components/runner/TrainingTestResult.tsx");
  assert.match(result, /if \(score >= 90\) return "excellent"/);
  assert.match(result, /if \(score >= 80\) return "veryGood"/);
  assert.match(result, /if \(score >= 70\) return "good"/);
  assert.match(result, /if \(score >= 60\) return "acceptable"/);
  assert.match(result, /const celebrate = score >= 80/);
  assert.match(result, /<CornerConfetti \/>/);
  assert.doesNotMatch(result, /motivation/);
  assert.doesNotMatch(result, /readingTitle/);
  assert.doesNotMatch(result, /nextStep/);
});

test("training result summary contains only core counts and requested insights", () => {
  const result = source("features/test-prep/components/runner/TrainingTestResult.tsx");
  for (const key of ["totalQuestions", "correctQuestions", "wrongQuestions", "unansweredQuestions", "elapsedTime", "averageQuestionTime", "bestLesson", "weakestLesson"]) {
    assert.match(result, new RegExp(`t\\(\\"${key}\\"\\)`));
  }
  assert.match(result, /grid grid-cols-3 border-t/);
  assert.match(result, /backHref = "\/tests\/training"/);
  assert.match(result, /href=\{backHref\}/);
  assert.match(result, /b\.correct - a\.correct/);
  assert.match(result, /lesson\.accuracy < 70/);
});

test("training result renders math, review flags and subject-aware question and lesson filters", () => {
  const result = source("features/test-prep/components/runner/TrainingTestResult.tsx");
  assert.match(result, /import LatexText/);
  assert.match(result, /<LatexText text=\{question\.prompt\}/);
  assert.match(result, /<LatexText text=\{option\}/);
  assert.match(result, /question\.isFlagged/);
  assert.match(result, /t\("flagged"\)/);
  assert.match(result, /SubjectTabs/);
  assert.match(result, /lessonGroups\.map/);
  assert.match(result, /question\.lesson\.title/);
});


test("training result uses locale-aware choice labels and simplified answer badges", () => {
  const result = source("features/test-prep/components/runner/TrainingTestResult.tsx");
  assert.match(result, /\["أ", "ب", "ج", "د"\]/);
  assert.match(result, /String\.fromCharCode\(65 \+ index\)/);
  assert.doesNotMatch(result, /t\("correctChoice"\)/);
  assert.match(result, /rounded-full bg-brand px-2\.5 py-1 text-white/);
  assert.match(result, /grade === "needsImprovement" \? "text-\[11px\]"/);
  assert.match(result, /backHref = "\/tests\/training"/);
  assert.match(result, /href=\{backHref\} className="flex h-11 w-full/);
  assert.doesNotMatch(result, /ChevronLeft/);
});
