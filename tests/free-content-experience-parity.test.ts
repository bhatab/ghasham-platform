import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

function source(path: string) {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

test("free training setup mirrors the real builder steps and settings", () => {
  const builder = source("components/tests/FreeTestExperience.tsx");
  for (const token of ["BuilderShell", "StepHeader", "LessonPicker", "settings.questionCount", "settings.revealTitle", "settings.shuffleQuestions", "settings.shuffleChoices", "durationChoice"]) {
    assert.match(builder, new RegExp(token.replace(".", "\\.")));
  }
  assert.match(builder, /StepHeader number=\{1\} title=\{t\("steps\.delivery"\)\}/);
  assert.match(builder, /StepHeader number=\{5\} title=\{t\("steps\.settings"\)\}/);
  assert.match(builder, /electronicOnly/);
  assert.match(builder, /sessionStorage\.setItem/);
});

test("free test runs on a standalone route without the site header or footer and remains stateless", () => {
  assert.equal(existsSync(new URL("../app/free-tests/run/[sourceId]/[mode]/page.tsx", import.meta.url)), true);
  const runPage = source("app/free-tests/run/[sourceId]/[mode]/page.tsx");
  const siteLayout = source("app/(site)/layout.tsx");
  const runner = source("components/tests/FreeTestRunner.tsx");
  const freeLib = source("lib/free-tests.ts");
  assert.match(runPage, /FreeTestRunScreen/);
  assert.match(siteLayout, /<Header/);
  assert.match(siteLayout, /<Footer/);
  assert.match(runner, /revealMode=\{isMock \? "after_completion" : revealMode\}/);
  assert.match(runner, /copyT\(isMock \? "sectionRemaining" : "remaining"\)/);
  assert.doesNotMatch(freeLib, /trainingTest\.(create|update)|TrainingTest/);
});


test("free runner removes AI and the save icon while keeping normal runner defaults intact", () => {
  const runner = source("components/tests/FreeTestRunner.tsx");
  const navigator = source("features/test-prep/components/runner/QuestionNavigator.tsx");
  assert.match(runner, /showCoach=\{false\}/);
  assert.match(runner, /showSaveExitIcon=\{false\}/);
  assert.doesNotMatch(runner, /coachEndpoint=/);
  assert.match(navigator, /showSaveExitIcon = true/);
  assert.match(navigator, /showSaveExitIcon \? <Save/);
});
