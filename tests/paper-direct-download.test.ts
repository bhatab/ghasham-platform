import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

function source(path: string) {
  return readFileSync(
    new URL(`../${path}`, import.meta.url),
    "utf8",
  );
}

test("server PDF strips browser preview vertical sheet margins", () => {
  const renderer = source(
    "lib/paper-pdf-renderer.ts",
  );

  assert.match(
    renderer,
    /margin-top: 0 !important/,
  );

  assert.match(
    renderer,
    /margin-bottom: 0 !important/,
  );
});

test("server PDF keeps each sheet safely inside one A4 page", () => {
  const renderer = source(
    "lib/paper-pdf-renderer.ts",
  );

  assert.match(
    renderer,
    /height: 296\.5mm !important/,
  );

  assert.match(
    renderer,
    /box-sizing: border-box !important/,
  );

  assert.match(
    renderer,
    /\.paper-sheet \+ \.paper-sheet[\s\S]*break-before: page !important/,
  );
});

test("server PDF isolation is present exactly once", () => {
  const renderer = source(
    "lib/paper-pdf-renderer.ts",
  );

  const matches =
    renderer.match(
      /data-server-pdf-isolated/g,
    ) ?? [];

  assert.equal(matches.length, 1);
});

test("paper download helper opens a dedicated download tab", () => {
  const helper = source(
    "components/tests/usePaperPdfDownload.ts",
  );

  assert.match(
    helper,
    /toast\.info/,
  );

  assert.match(helper, /paperDownloadTabHref/);
  assert.match(helper, /window\.open\(href, "_blank"/);
  assert.match(helper, /preparedTab\.location\.replace\(href\)/);
});

test("paper print page is internal-only and redirects normal users to PDF", () => {
  const page = source(
    "app/tests/print/[testId]/page.tsx",
  );

  assert.match(
    page,
    /query\.serverPdf !== "1"/,
  );

  assert.match(
    page,
    /\/api\/tests\/paper\/\$\{testId\}\/pdf/,
  );
});

test("history no longer sends print clicks to the preview route", () => {
  const history = source(
    "components/tests/TrainingTestsHistory.tsx",
  );

  assert.match(
    history,
    /downloadPaperPdf\(test\.id\)/,
  );

  assert.doesNotMatch(
    history,
    /router\.push\(`\/tests\/print\/\$\{test\.id\}/,
  );
});

test("new paper tests download immediately instead of navigating to preview", () => {
  const builder = source(
    "components/tests/TestBuilder.tsx",
  );

  assert.match(
    builder,
    /delivery === "paper"/,
  );

  assert.match(builder, /preparePaperDownloadTab\(\)/);
  assert.match(builder, /downloadPaperPdf\(payload\.id, paperDownloadTab\)/);
  assert.match(builder, /router\.push\("\/tests\/training\/history"\)/);
});
