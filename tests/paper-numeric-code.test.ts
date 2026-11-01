import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

function source(path: string) {
  return readFileSync(
    new URL(`../${path}`, import.meta.url),
    "utf8",
  );
}

test("paper tests use a six-digit million-value code space", () => {
  const shared = source("lib/paper-test-code-shared.ts");

  assert.match(
    shared,
    /PAPER_TEST_CODE_SPACE = 1_000_000/,
  );
  assert.match(shared, /padStart\(6, "0"\)/);
});

test("paper code formatting stays client-safe", () => {
  const shared = source("lib/paper-test-code-shared.ts");

  assert.doesNotMatch(
    shared,
    /server-only|prisma|mariadb/i,
  );
});

test("paper code allocator remains server-only", () => {
  const allocator = source("lib/paper-test-code.ts");

  assert.match(allocator, /import "server-only"/);
  assert.match(allocator, /@\/lib\/prisma/);
});

test("paper codes are reused only when no active paper test owns the candidate", () => {
  const allocator = source("lib/paper-test-code.ts");

  assert.match(allocator, /status: "active"/);
  assert.match(allocator, /paperCode: candidate/);
  assert.match(allocator, /if \(!activeOwner\)/);
  assert.match(
    allocator,
    /%[\s\S]*PAPER_TEST_CODE_SPACE_BIGINT/,
  );
});

test("printed paper keeps machine-readable shaded cells without showing the numeric code", () => {
  const print = source(
    "components/tests/PaperTestPrint.tsx",
  );

  assert.match(
    print,
    /encodeOmrPaperCode\(paperCode, sheetIndex\)/,
  );
  assert.match(print, /data-paper-code-bit/);

  assert.doesNotMatch(
    print,
    /formatPaperTestCode\(paperCode\)/,
  );
  assert.doesNotMatch(print, /codeLabel/);
  assert.doesNotMatch(print, /copyT\("testCode"\)/);
});

test("OMR verifies numeric paper code and sheet number", () => {
  const omr = source(
    "components/tests/paper/omr-client.ts",
  );

  assert.match(omr, /OMR_CODE_WRONG_TEST/);
  assert.match(omr, /OMR_CODE_WRONG_PAGE/);
  assert.match(omr, /OMR_CODE_REQUIRED/);
  assert.match(omr, /decodeOmrPaperCode/);
});

test("schema persists allocator cursor and paper code", () => {
  const schema = source("prisma/schema.prisma");

  assert.match(
    schema,
    /paperCodeCursor\s+BigInt\s+@default\(0\)/,
  );
  assert.match(schema, /paperCode\s+Int\?/);
  assert.match(
    schema,
    /@@index\(\[userId, paperCode, status\]\)/,
  );
});
