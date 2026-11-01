import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { classifyOmrScoreRows } from "../components/tests/paper/omr-client.ts";

function source(path: string) {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

test("OMR leaves an empty row unanswered even when option A has darker printed ink", () => {
  const rows = Array.from({ length: 24 }, (_, index) =>
    index === 7
      ? [0.152, 0.09, 0.34, 0.08]
      : [0.15 + (index % 3) * 0.002, 0.09, 0.10, 0.08],
  );
  const result = classifyOmrScoreRows(rows);
  for (const [index, detection] of result.entries()) {
    if (index === 7) {
      assert.equal(detection.state, "clear");
      assert.equal(detection.displayIndex, 2);
    } else {
      assert.equal(detection.state, "blank");
      assert.equal(detection.displayIndex, null);
    }
  }
});

test("both paper grading methods expose a usage explanation button", () => {
  const grader = source("components/tests/PaperTestGrader.tsx");
  const ar = source("messages/ar.json");
  assert.ok((grader.match(/copyT\("howToUse"\)/g) ?? []).length >= 2);
  assert.match(grader, /omrUsageSteps/);
  assert.match(grader, /manualUsageSteps/);
  assert.match(ar, /"howToUse": "شرح طريقة الاستخدام"/);
});


test("paper grader help uses the shared system dialog without a help icon or blank-answer sentence", () => {
  const grader = source("components/tests/PaperTestGrader.tsx");
  const ar = source("messages/ar.json");
  assert.match(grader, /from "@\/components\/ui\/Dialog"/);
  assert.match(grader, /<Dialog open=\{helpOpen\}/);
  assert.doesNotMatch(grader, /CircleHelp/);
  assert.doesNotMatch(ar, /الأسئلة الفارغة تبقى بدون إجابة/);
});
