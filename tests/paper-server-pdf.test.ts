import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

function source(path: string) {
  return readFileSync(
    new URL(`../${path}`, import.meta.url),
    "utf8",
  );
}

test("paper PDF cache expires after five days", () => {
  const cache = source(
    "lib/paper-pdf-cache.ts",
  );

  assert.match(
    cache,
    /PAPER_PDF_CACHE_TTL_MS[\s\S]*5 \* 24 \* 60 \* 60 \* 1000/,
  );
});

test("paper PDF cache is capped at five GiB and removes oldest files first", () => {
  const cache = source(
    "lib/paper-pdf-cache.ts",
  );

  assert.match(
    cache,
    /PAPER_PDF_CACHE_MAX_BYTES[\s\S]*5 \* 1024 \* 1024 \* 1024/,
  );

  assert.match(
    cache,
    /entries\.sort\([\s\S]*a\.mtimeMs - b\.mtimeMs/,
  );

  assert.match(
    cache,
    /totalBytes <=[\s\S]*PAPER_PDF_CACHE_MAX_BYTES/,
  );
});

test("paper PDFs are generated one at a time", () => {
  const renderer = source(
    "lib/paper-pdf-renderer.ts",
  );

  assert.match(
    renderer,
    /function enqueueOneAtATime/,
  );

  assert.match(
    renderer,
    /paperPdfQueue/,
  );
});

test("server renderer reuses one Chromium browser and closes it after idle time", () => {
  const renderer = source(
    "lib/paper-pdf-renderer.ts",
  );

  assert.match(
    renderer,
    /paperPdfBrowserPromise/,
  );

  assert.match(
    renderer,
    /BROWSER_IDLE_MS = 2 \* 60 \* 1000/,
  );

  assert.match(
    renderer,
    /scheduleIdleBrowserClose/,
  );
});

test("server renderer prints fixed A4 pages using Chromium PDF", () => {
  const renderer = source(
    "lib/paper-pdf-renderer.ts",
  );

  assert.match(
    renderer,
    /page\.pdf\(/,
  );

  assert.match(
    renderer,
    /format: "A4"/,
  );

  assert.match(
    renderer,
    /preferCSSPageSize: true/,
  );

  assert.match(
    renderer,
    /printBackground: true/,
  );
});

test("server renderer waits for fonts and images without user scrolling", () => {
  const renderer = source(
    "lib/paper-pdf-renderer.ts",
  );

  assert.match(
    renderer,
    /document\.fonts\.ready/,
  );

  assert.match(
    renderer,
    /image\.loading = "eager"/,
  );

  assert.match(
    renderer,
    /data-paper-document/,
  );
});

test("paper print client downloads generated PDF from server API", () => {
  const print = source(
    "components/tests/PaperTestPrint.tsx",
  );

  assert.match(
    print,
    /\/api\/tests\/paper\/\$\{encodeURIComponent\(test\.id\)\}\/pdf/,
  );

  assert.doesNotMatch(
    print,
    /const blob = await buildPdfBlob\(\)/,
  );
});
