import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

function source(path: string) {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

test("competition uses a site-wide idempotent XP ledger", () => {
  const schema = source("prisma/schema.prisma");
  const xp = source("lib/xp.ts");
  const migration = source(
    "prisma/migrations/20260825230000_global_xp_handwriting/migration.sql",
  );
  assert.match(schema, /model StudentXpEvent/);
  assert.match(schema, /@@unique\(\[userId, sourceType, sourceId\]\)/);
  assert.match(xp, /prisma\.studentXpEvent\.upsert/);
  assert.match(xp, /trainingTest: "training_test"/);
  assert.match(xp, /lessonCompletion: "lesson_completion"/);
  assert.match(xp, /bookAccess: "book_access"/);
  assert.match(migration, /FROM `training_tests`/);
  assert.match(migration, /FROM `lesson_progress`/);
  assert.match(migration, /FROM `book_downloads`/);
});

test("current site activities award global XP exactly through the shared service", () => {
  const lessons = source("actions/lessons.ts");
  const training = source("lib/training-tests.ts");
  const books = source("app/api/files/books/[bookId]/[fileName]/route.ts");
  assert.match(lessons, /XP_SOURCE\.lessonCompletion/);
  assert.match(training, /XP_SOURCE\.trainingTest/);
  assert.match(books, /XP_SOURCE\.bookAccess/);
});

test("competition is scoped to the selected course", () => {
  const page = source("app/(site)/competition/page.tsx");
  const xp = source("lib/xp.ts");
  assert.match(page, /getCompetitionProfile\(user\.id, selectedCourse\.id\)/);
  assert.match(page, /getCourseLeaderboard\(user\.id, selectedCourse\.id\)/);
  assert.match(page, /getSelectedCourse/);
  assert.match(xp, /prisma\.studentXpEvent\.groupBy/);
  assert.match(xp, /courseId/);
  assert.match(xp, /isAdmin: false/);
});

test("badge catalog is substantial and has no easy tier", () => {
  const xp = source("lib/xp.ts");
  const count = [...xp.matchAll(/\bbadge\(\s*"/g)].length;
  assert.ok(count >= 24, `expected at least 24 badges, found ${count}`);
  assert.match(xp, /"medium"/);
  assert.match(xp, /"hard"/);
  assert.match(xp, /"elite"/);
  assert.doesNotMatch(xp, /difficulty: "easy"/);
});
