import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

function source(path: string) {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

test("paper grader keeps upload flow and exposes disabled mock camera without mounting a phone camera flow", () => {
  const grader = source("components/tests/PaperTestGrader.tsx");
  assert.doesNotMatch(grader, /PaperOmrCamera/);
  assert.doesNotMatch(grader, /setCameraPage/);
  assert.match(grader, /copyT\("camera"\)/);
  assert.match(grader, /disabled=\{!omrEnabled\}/);
  assert.match(grader, /copyT\("comingSoon"\)/);
});

test("paper upload requires numeric code verification for the expected test", () => {
  const omr = source("components/tests/paper/omr-client.ts");
  assert.match(omr, /expectedPaperCode/);
  assert.match(omr, /OMR_CODE_REQUIRED/);
  assert.match(omr, /OMR_CODE_WRONG_TEST/);
  assert.match(omr, /OMR_CODE_WRONG_PAGE/);
});

test("paper grader no longer renders the repeated lower totals strip", () => {
  const grader = source("components/tests/PaperTestGrader.tsx");
  assert.doesNotMatch(grader, /totals\.clear/);
  assert.doesNotMatch(grader, /totals\.blank/);
  assert.doesNotMatch(grader, /totals\.uncertain/);
});
