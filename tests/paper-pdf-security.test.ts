import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

function read(path: string) {
  return readFileSync(path, "utf8");
}

test("book PDF tracking no longer writes the old English subject and forces template refresh", () => {
  const tracking = read("lib/pdf-tracking.ts");
  assert.match(tracking, /PDF_TRACKING_TEMPLATE_VERSION = 2/);
  assert.doesNotMatch(tracking, /pdf\.setSubject\("Personalized educational copy/);
  assert.match(tracking, /removeLegacyTrackingSubject/);
});

test("paper PDF downloads are personalized like protected book copies", () => {
  const tracking = read("lib/pdf-tracking.ts");
  const route = read("app/api/tests/paper/[testId]/pdf/route.ts");
  const limits = read("lib/ratelimit.ts");

  assert.match(tracking, /GHASHAM_PAPER_META_V1:/);
  assert.match(tracking, /documentType: "paper_test"/);
  assert.match(tracking, /downloadId: string/);
  assert.match(tracking, /phone: string/);
  assert.match(tracking, /testId: string/);
  assert.match(tracking, /paperCode: number/);
  assert.match(route, /personalizePaperTestPdf\(result\.pdf/);
  assert.match(route, /randomUUID\(\)/);
  assert.match(route, /PAPER_TEST_PDF_DOWNLOADED/);
  assert.match(route, /X-Ghasham-Document-Id/);
  assert.match(route, /readClientIp/);
  assert.match(route, /user-agent/);
  assert.match(limits, /paperPdfDownloadRateLimit/);
});

test("book and paper PDFs keep per-copy metadata without PDF encryption", () => {
  const bookRoute = read("app/api/files/books/[bookId]/[fileName]/route.ts");
  const paperRoute = read("app/api/tests/paper/[testId]/pdf/route.ts");

  assert.doesNotMatch(bookRoute, /pdf-encryption|encryptPdfForStudent/);
  assert.doesNotMatch(paperRoute, /pdf-encryption|encryptPdfForStudent/);
  assert.match(bookRoute, /encodePdfTrackingPayload/);
  assert.match(paperRoute, /personalizePaperTestPdf\(result\.pdf/);
});

test("admin PDF tracing reads metadata directly and recognizes paper-test metadata", () => {
  const tracking = read("lib/pdf-tracking.ts");
  const trace = read("actions/admin/book-trace.ts");
  const tool = read("components/admin/StudentBookTraceTool.tsx");

  assert.match(tracking, /extractPlatformPdfTracking/);
  assert.match(tracking, /GhashamPaperMeta/);
  assert.doesNotMatch(trace, /pdf-encryption|decryptPdfForInspection/);
  assert.match(trace, /extractPlatformPdfTracking\(uploaded\)/);
  assert.match(trace, /tracking\?\.kind === "paper_test"/);
  assert.match(trace, /deliveryMode: "paper"/);
  assert.match(tool, /row\.documentType === "paper_test"/);
});
