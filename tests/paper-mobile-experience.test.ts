import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

function source(path: string) {
  return readFileSync(
    new URL(`../${path}`, import.meta.url),
    "utf8",
  );
}

test("paper PDF save supports mobile native share and mobile PDF viewer fallback", () => {
  const print = source(
    "components/tests/PaperTestPrint.tsx",
  );

  assert.match(print, /navigator\.share/);
  assert.match(print, /navigator\.canShare/);
  assert.match(print, /window\.location\.assign\(url\)/);
  assert.match(print, /paper-document-preview/);
  assert.match(print, /sm:flex-row/);
});

test("answer sheet instructions are multiline and protect machine-readable marks", () => {
  const print = source(
    "components/tests/PaperTestPrint.tsx",
  );
  const ar = source("messages/ar.json");

  assert.match(print, /whitespace-pre-line/);
  assert.match(ar, /لا تجعّدها/);
  assert.match(ar, /الخانات والعلامات السوداء الجاهزة/);
});

test("photo grading shows capture guidance before image upload", () => {
  const grader = source(
    "components/tests/PaperTestGrader.tsx",
  );
  const ar = source("messages/ar.json");

  assert.match(grader, /photoTipsTitle/);
  assert.match(grader, /photoTips\.map/);
  assert.match(ar, /صفحة تظليل واحدة فقط/);
  assert.match(ar, /إضاءة جيدة ومتوازنة/);
  assert.match(ar, /لا تضع أصابعك/);
});
