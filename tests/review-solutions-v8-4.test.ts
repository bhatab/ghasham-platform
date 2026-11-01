import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

function source(path: string) { return readFileSync(new URL(`../${path}`, import.meta.url), "utf8"); }

test("review boxes can reveal the correct solution without removing the question", () => {
  const page = source("app/(site)/tests/training/review-boxes/[boxId]/page.tsx");
  const component = source("components/tests/TrainingReviewBoxQuestions.tsx");
  assert.match(page, /correctOption: true/);
  assert.match(component, /showSolution/);
  assert.match(component, /hideSolution/);
  assert.match(component, /index === question\.correctOption/);
});
