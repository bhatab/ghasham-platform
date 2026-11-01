import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

function source(path: string) {
  return readFileSync(
    new URL(`../${path}`, import.meta.url),
    "utf8",
  );
}

test("PDF uses screen media like the preview", () => {
  const renderer = source(
    "lib/paper-pdf-renderer.ts",
  );

  assert.match(
    renderer,
    /media: "screen"/,
  );

  assert.doesNotMatch(
    renderer,
    /media: "print"/,
  );
});

test("PDF renderer keeps root classes and inherited RTL context", () => {
  const renderer = source(
    "lib/paper-pdf-renderer.ts",
  );

  assert.doesNotMatch(
    renderer,
    /removeAttribute\("class"\)/,
  );

  assert.doesNotMatch(
    renderer,
    /replaceChildren\(documentRoot\)/,
  );
});

test("PDF renderer uses canonical preview viewport", () => {
  const renderer = source(
    "lib/paper-pdf-renderer.ts",
  );

  assert.match(
    renderer,
    /PAPER_PDF_VIEWPORT_WIDTH \|\| 1710/,
  );

  assert.match(
    renderer,
    /PAPER_PDF_VIEWPORT_HEIGHT \|\| 1200/,
  );
});

test("preview parity update invalidates old PDF cache", () => {
  const renderer = source(
    "lib/paper-pdf-renderer.ts",
  );

  assert.match(
    renderer,
    /paper-a4-server-v8-mock-watermark-20260826/,
  );
});
