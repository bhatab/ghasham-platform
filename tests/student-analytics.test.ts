import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

function source(path: string) {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

test("analytics defaults to two weeks and supports four useful ranges", () => {
  const analytics = source("lib/student-analytics.ts");
  assert.match(analytics, /type AnalyticsRangeDays = 7 \| 14 \| 30 \| 60/);
  assert.match(analytics, /VALID_RANGES/);
  assert.match(analytics, /: AnalyticsRangeDays = 14/);
  assert.match(analytics, /previousStart/);
});

test("analytics reads the full selected window and indexes tests and answers by user and time", () => {
  const analytics = source("lib/student-analytics.ts");
  const schema = source("prisma/schema.prisma");
  assert.doesNotMatch(analytics, /take:\s*240/);
  assert.match(analytics, /answeredAt:\s*\{\s*gte: previousStart\s*\}/);
  assert.match(schema, /@@index\(\[userId, status, completedAt\]\)/);
  assert.match(schema, /@@index\(\[userId, answeredAt, testId\]\)/);
});

test("test analytics stays focused on current period performance", () => {
  const analytics = source("lib/student-analytics.ts");
  assert.match(analytics, /completedTests: currentScores\.length/);
  assert.match(analytics, /correctAnswers: currentCorrect/);
  assert.match(analytics, /averageResponseSeconds/);
  assert.doesNotMatch(analytics, /badgeCatalog/);
  assert.doesNotMatch(analytics, /getLeaderboard/);
});

test("strengths and focus lessons require meaningful evidence", () => {
  const analytics = source("lib/student-analytics.ts");
  assert.match(analytics, /attempts < 3/);
  assert.match(analytics, /accuracy >= 82/);
  assert.match(analytics, /accuracy >= 65/);
  assert.match(analytics, /lesson\.status === "strong"/);
  assert.match(analytics, /lesson\.status === "needs_work"/);
});

test("repeated mistakes require an actual repeat inside selected period and carry review-style question data", () => {
  const analytics = source("lib/student-analytics.ts");
  assert.match(analytics, /if \(!answer\.isCorrect\)/);
  assert.match(analytics, /\.filter\(\(item\) => item\.wrongCount >= 2\)/);
  assert.match(analytics, /optionA: true/);
  assert.match(analytics, /hasImage/);
  assert.match(analytics, /sectionTitle/);
  assert.match(analytics, /topRepeatedSubject/);
  assert.match(analytics, /topRepeatedLesson/);
});

test("detailed analytics contains every curriculum section and lesson", () => {
  const analytics = source("lib/student-analytics.ts");
  assert.match(analytics, /prisma\.curriculum\.findMany/);
  assert.match(analytics, /sections: CurriculumSectionPerformance\[\]/);
  assert.match(analytics, /lessons: CurriculumLessonPerformance\[\]/);
  assert.match(analytics, /curricula,/);
});
