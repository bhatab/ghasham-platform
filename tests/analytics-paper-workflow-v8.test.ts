import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

function source(path: string) {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

test("analytics UI uses three focused tabs and week month range controls", () => {
  const page = source("app/(site)/analytics/page.tsx");
  assert.match(page, /RANGES: AnalyticsRangeDays\[\] = \[7, 14, 30, 60\]/);
  assert.match(page, /"overview", "details", "mistakes"/);
  assert.match(page, /normalizeAnalyticsRange/);
  const repeated = source("components/tests/AnalyticsRepeatedMistakes.tsx");
  assert.match(repeated, /AnalyticsRepeatedTestButton/);
});

test("repeated mistakes can create a dedicated training test", () => {
  const schema = source("features/test-prep/schemas/api.ts");
  const route = source("app/api/tests/training/quick/route.ts");
  assert.match(schema, /"repeated_mistakes"/);
  assert.match(route, /counts\.set|count >= 2/);
  assert.match(route, /NO_REPEATED_ERROR_QUESTIONS/);
  assert.match(route, /count >= 2/);
});

test("paper creation preopens a download tab then sends current page to history", () => {
  const builder = source("components/tests/TestBuilder.tsx");
  const helper = source("components/tests/usePaperPdfDownload.ts");
  const page = source("components/tests/PaperDownloadTab.tsx");
  assert.match(builder, /preparePaperDownloadTab\(\)/);
  assert.match(builder, /router\.push\("\/tests\/training\/history"\)/);
  assert.match(helper, /paperDownloadTabHref/);
  assert.match(page, /\/api\/tests\/paper\/\$\{encodeURIComponent\(testId\)\}\/pdf/);
  assert.match(page, /anchor\.click\(\)/);
});
