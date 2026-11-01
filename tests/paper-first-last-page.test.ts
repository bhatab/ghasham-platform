import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

function source(path: string) {
  return readFileSync(
    new URL(`../${path}`, import.meta.url),
    "utf8",
  );
}

test("cover created-for footer is pinned inside the first A4 sheet", () => {
  const print = source(
    "components/tests/PaperTestPrint.tsx",
  );

  assert.match(
    print,
    /paper-sheet relative mx-auto flex flex-col/,
  );

  assert.match(
    print,
    /absolute inset-x-\[18mm\] bottom-\[18mm\][\s\S]*createdFor/,
  );
});

test("full OMR sheets keep their original four physical column centers", () => {
  const omr = source(
    "components/tests/paper/omr-client.ts",
  );

  assert.match(
    omr,
    /OMR_COLUMN_CENTERS = \[140, 380, 620, 860\]/,
  );

  assert.match(
    omr,
    /4: OMR_COLUMN_CENTERS/,
  );
});

test("partial OMR sheets use centered columns", () => {
  const omr = source(
    "components/tests/paper/omr-client.ts",
  );

  assert.match(
    omr,
    /1: \[500\]/,
  );

  assert.match(
    omr,
    /2: \[380, 620\]/,
  );

  assert.match(
    omr,
    /3: \[260, 500, 740\]/,
  );
});

test("printer and scanner share the same adaptive OMR column helper", () => {
  const print = source(
    "components/tests/PaperTestPrint.tsx",
  );

  const omr = source(
    "components/tests/paper/omr-client.ts",
  );

  assert.match(
    print,
    /getOmrColumnCenter/,
  );

  assert.match(
    omr,
    /getOmrColumnCenter\(column, pageQuestionCount\) \+ offset/,
  );
});

test("first-last fix invalidates previous generated PDF cache", () => {
  const renderer = source(
    "lib/paper-pdf-renderer.ts",
  );

  assert.match(
    renderer,
    /paper-a4-server-v8-mock-watermark-20260826/,
  );
});
