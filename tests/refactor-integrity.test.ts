import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

function source(path: string) {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

test("test builder keeps delivery icons imported after component extraction", () => {
  const text = source("components/tests/TestBuilder.tsx");
  assert.match(text, /import \{[^}]*\bFileText\b[^}]*\bLaptop\b[^}]*\} from "lucide-react";/s);
});

test("training runner uses the client-safe training contract", () => {
  const text = source("components/tests/TrainingTestRunner.tsx");
  assert.match(
    text,
    /import \{[^}]*\bTRAINING_TEST_WINDOW_RADIUS\b[^}]*\} from "@\/features\/test-prep\/model\/training-test-contract";/s,
  );
  assert.doesNotMatch(text, /from "@\/lib\/training-tests"/);
  assert.doesNotMatch(text, /(?<!TRAINING_TEST_)\bWINDOW_RADIUS\b/);
});

test("training contract stays client-safe", () => {
  const text = source("features/test-prep/model/training-test-contract.ts");
  assert.doesNotMatch(text, /server-only/);
  assert.doesNotMatch(text, /@\/lib\/prisma/);
  assert.doesNotMatch(text, /from "node:/);
});

test("client training UI never imports the server training service", () => {
  const runner = source("components/tests/TrainingTestRunner.tsx");
  const card = source("features/test-prep/components/runner/TrainingQuestionCard.tsx");
  assert.doesNotMatch(runner, /@\/lib\/training-tests/);
  assert.doesNotMatch(card, /@\/lib\/training-tests/);
});

test("training question card accepts the runner's unloaded null state", () => {
  const text = source("features/test-prep/components/runner/TrainingQuestionCard.tsx");
  assert.match(text, /question:\s*TrainingQuestionPayload\s*\|\s*null\s*\|\s*undefined;/);
});

test("test-prep query service is explicitly server-only", () => {
  const text = source("lib/test-prep.ts");
  assert.match(text, /^import "server-only";/);
  assert.match(text, /@\/lib\/prisma/);
});

test("test-prep client models do not depend on Prisma services", () => {
  const contentContract = source("features/test-prep/model/content-contract.ts");
  const trainingContract = source("features/test-prep/model/training-test-contract.ts");
  for (const text of [contentContract, trainingContract]) {
    assert.doesNotMatch(text, /server-only/);
    assert.doesNotMatch(text, /@\/lib\/prisma/);
    assert.doesNotMatch(text, /from "node:/);
  }
});
