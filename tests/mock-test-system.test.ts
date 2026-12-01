import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

test("mock paper assets contain only the required legacy pages", () => {
  const required = [
    "w3.jpeg", "w4.jpeg", "w5.jpeg", "w6.jpeg",
    "1c.jpg", "1t.jpg", "2c.jpg", "2t.jpg", "3c.jpg", "3t.jpg",
    "4c.jpg", "4t.jpg", "5c.jpg", "5t.jpg", "watermark.jpg",
  ];
  for (const file of required) assert.equal(existsSync(join(root, "public/test-paper/mock", file)), true, file);
  for (const file of ["w1.jpeg", "w2.jpeg", "wLAST.jpeg"]) {
    assert.equal(existsSync(join(root, "public/test-paper/mock", file)), false, `${file} must stay unused`);
  }
});

test("mock generation keeps the fixed exam structure", () => {
  const source = read("features/test-prep/model/mock-test-contract.ts");
  assert.match(source, /MOCK_TEST_SECTION_COUNT = 5/);
  assert.match(source, /MOCK_TEST_SECTION_QUESTIONS = 22/);
  assert.match(source, /MOCK_TEST_QUESTION_COUNT = 110/);
  assert.match(source, /MOCK_TEST_SECTION_MINUTES = 25/);
  assert.match(source, /math: 6/);
  assert.match(source, /physics: 6/);
  assert.match(source, /chemistry: 5/);
  assert.match(source, /biology: 5/);
  assert.match(read("lib/mock-tests.ts"), /selected\.push\(\.\.\.shuffled\(sectionQuestions\)\)/);
});

test("mock creation supports paper and electronic while keeping the hidden source and fixed structure", () => {
  const route = read("app/api/tests/mock/route.ts");
  const schema = read("features/test-prep/schemas/api.ts");
  assert.match(route, /generationMode: "mock"/);
  assert.match(schema, /deliveryMode: z\.enum\(\["electronic", "paper"\]\)/);
  assert.match(route, /shuffleQuestions: true/);
  assert.match(route, /durationSeconds: MOCK_TEST_DURATION_SECONDS/);
  assert.match(route, /MOCK_TEST_SECTION_SECONDS/);
  assert.match(route, /questionCount: MOCK_TEST_QUESTION_COUNT/);
  assert.match(route, /mockTestCurriculumGroupId/);
});

test("electronic mock is section-locked, timed per section, and disables active-test assistance", () => {
  const runner = read("components/tests/TrainingTestRunner.tsx");
  const sectionRoute = read("app/api/tests/training/[testId]/section/route.ts");
  const stateRoute = read("app/api/tests/training/[testId]/state/route.ts");
  const questions = read("lib/training-tests.ts");
  const coach = read("app/api/tests/training/[testId]/coach/route.ts");
  const explanations = read("app/api/tests/training/[testId]/questions/[questionId]/explanations/route.ts");
  const notes = read("app/api/tests/training/[testId]/notes/route.ts");

  assert.match(runner, /isElectronicMock/);
  assert.match(runner, /sectionQuestionIds/);
  assert.match(runner, /submitMockSection/);
  assert.match(runner, /reviewSectionBeforeSubmit/);
  assert.match(sectionRoute, /MOCK_TEST_SECTION_SECONDS/);
  assert.match(sectionRoute, /currentPosition: nextBounds\.startPosition/);
  assert.match(questions, /expiresAt: null/);
  assert.match(questions, /expiresAt: new Date\(\s*sectionStartedAt\.getTime\(\) \+ MOCK_TEST_SECTION_SECONDS \* 1000,?\s*\)/);
  assert.match(stateRoute, /MOCK_SECTION_LOCKED/);
  assert.match(questions, /visibleItems = bounds/);
  assert.match(coach, /generationMode: \{ not: "mock" \}/);
  assert.match(explanations, /generationMode: \{ not: "mock" \}/);
  assert.match(runner, /showCoach=\{!isElectronicMock\}/);
  assert.match(notes, /getMockSectionBounds\(getMockSectionIndex\(item\.test\.currentPosition\)\)/);
  assert.match(notes, /MOCK_SECTION_LOCKED/);
  assert.match(notes, /SECTION_TIME_EXPIRED/);
});

test("mock print uses app cover, W3-W5, programmable W6 answer sheet, section assets, and shared watermark", () => {
  const source = read("components/tests/PaperTestPrint.tsx");
  assert.match(source, /\[3, 4, 5\]/);
  assert.match(source, /MockW6AnswerSheet/);
  assert.match(source, /\/test-paper\/mock\/w6\.jpeg/);
  assert.match(source, /OMR_MOCK_W6_CODE_CELL_Y/);
  assert.match(source, /\/test-paper\/mock\/\$\{section\.sectionIndex \+ 1\}c\.jpg/);
  assert.match(source, /\/test-paper\/mock\/\$\{section\.sectionIndex \+ 1\}t\.jpg/);
  assert.match(source, /mixBlendMode: "multiply"/);
  assert.match(source, /<PaperWatermark \/>/);
  assert.doesNotMatch(source, /w1\.jpeg|w2\.jpeg|wLAST/);
});

test("mock paper grading uses the W6 OMR template while manual key stays shared", () => {
  const page = read("app/(site)/tests/paper/[testId]/grade/page.tsx");
  const grader = read("components/tests/PaperTestGrader.tsx");
  const omr = read("components/tests/paper/omr-client.ts");
  const api = read("app/api/tests/paper/[testId]/grade/route.ts");
  assert.match(page, /generationMode: test\.generationMode/);
  assert.match(page, /omrEnabled/);
  assert.match(grader, /isMock \? "mock_w6"/);
  assert.match(omr, /OMR_MOCK_W6_GROUP_X/);
  assert.match(omr, /OMR_MOCK_W6_ROW_Y/);
  assert.doesNotMatch(api, /MOCK_OMR_NOT_AVAILABLE/);
  assert.match(api, /method === "manual_key"/);
});

test("training lists and analytics exclude mocks while shared history can load mock mode", () => {
  for (const file of [
    "app/(site)/tests/training/page.tsx",
    "app/(site)/tests/training/new/page.tsx",
    "lib/student-analytics.ts",
  ]) {
    assert.match(read(file), /generationMode: \{ not: "mock" \}/, file);
  }
  const history = read("app/api/tests/training/history/route.ts");
  assert.match(history, /const isMock = params\.get\("mode"\) === "mock"/);
  assert.match(history, /generationMode: isMock \? "mock" : \{ not: "mock" \}/);
});

test("admin has a private mock curriculum source setting and migration", () => {
  assert.match(read("prisma/schema.prisma"), /mockTestCurriculumGroupId\s+String\?/);
  assert.match(read("prisma/migrations/20260826203000_mock_test_system/migration.sql"), /mockTestCurriculumGroupId/);
  assert.match(read("app/admin/(panel)/courses/[courseId]/test-bank/page.tsx"), /mockTestCurriculumGroupId/);
});
