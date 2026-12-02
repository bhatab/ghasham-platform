import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = process.cwd();

test("offline pages detect an unreachable app origin and invalidate stale shell caches", async () => {
  const [guard, worker] = await Promise.all([
    readFile(`${root}/components/offline/OfflinePageGuard.tsx`, "utf8"),
    readFile(`${root}/public/service-worker.js`, "utf8"),
  ]);
  assert.match(guard, /fetch\("\/api\/health",\s*\{[\s\S]*?cache: "no-store"/);
  assert.match(guard, /setInterval\(updateAvailability, 15000\)/);
  assert.match(worker, /ghasham-app-shell-v3/);
  assert.match(worker, /ghasham-static-assets-v3/);
});

test("offline exam schema and migration are additive and idempotency is database-enforced", async () => {
  const [schema, migration, route] = await Promise.all([
    readFile(`${root}/prisma/schema.prisma`, "utf8"),
    readFile(`${root}/prisma/migrations/20261130100000_offline_exam_attempts/migration.sql`, "utf8"),
    readFile(`${root}/app/api/offline/attempts/route.ts`, "utf8"),
  ]);
  assert.match(schema, /offlineAttemptId\s+String\?\s+@unique/);
  assert.match(schema, /origin\s+String\s+@default\("online"\)/);
  assert.match(migration, /ADD COLUMN `origin` VARCHAR\(16\) NOT NULL DEFAULT 'online'/);
  assert.match(migration, /ADD UNIQUE INDEX `training_tests_offlineAttemptId_key`/);
  assert.doesNotMatch(migration, /DROP\s+(?:TABLE|COLUMN)|DELETE\s+FROM|TRUNCATE/i);
  assert.match(route, /where: \{ offlineAttemptId: attempt\.attemptId \}/);
  assert.match(route, /mode: z\.enum\(\["training", "mock"\]\)\.default\("training"\)/);
  assert.match(route, /generationMode: attempt\.mode === "mock" \? "mock" : "custom"/);
  assert.match(route, /MOCK_TEST_SUBJECT_PER_SECTION\[subject\]/);
  assert.match(route, /isolationLevel: "Serializable"/);
});

test("offline mock entry is limited to downloaded banks and syncs as a mock attempt", async () => {
  const [entry, sync, mockPage] = await Promise.all([
    readFile(`${root}/components/tests/OfflineExamAccess.tsx`, "utf8"),
    readFile(`${root}/features/test-prep/client/offline-sync.ts`, "utf8"),
    readFile(`${root}/components/tests/MockTestsDashboard.tsx`, "utf8"),
  ]);
  assert.match(entry, /mode\?: Mode/);
  assert.match(entry, /const bank = await readQuestionBank\(section\.key\)/);
  assert.match(entry, /\n\s*mode,/);
  assert.match(entry, /durationSeconds: MOCK_TEST_DURATION_SECONDS/);
  assert.match(entry, /remainingSeconds: MOCK_TEST_SECTION_SECONDS/);
  assert.match(entry, /MOCK_TEST_SUBJECT_TOTALS\[subject\]/);
  assert.match(sync, /mode: attempt\.mode \?\? "training"/);
  assert.match(mockPage, /mode="mock"/);
});

test("offline answers and attempt snapshot commit together before the UI accepts an answer", async () => {
  const [store, runner] = await Promise.all([
    readFile(`${root}/features/test-prep/client/offline-store.ts`, "utf8"),
    readFile(`${root}/components/offline/OfflineTestRunner.tsx`, "utf8"),
  ]);
  assert.match(store, /database\.transaction\(event \? \[RECORDS_STORE, EVENTS_STORE\] : \[RECORDS_STORE\], "readwrite"\)/);
  assert.match(store, /transaction\.objectStore\(RECORDS_STORE\)\.put\(makeRecord\(`attempt:/);
  assert.match(store, /transaction\.objectStore\(EVENTS_STORE\)\.put\(makeRecord\(`attempt:/);
  assert.match(runner, /await saveAttempt\(updated, \{ type: "answer"/);
  assert.ok(runner.indexOf("await saveAttempt(updated, { type: \"answer\"") < runner.indexOf("setAttempt(updated);", runner.indexOf("await saveAttempt(updated, { type: \"answer\"")));
});

test("question updates publish the complete version set before pruning old question records", async () => {
  const [panel, store] = await Promise.all([
    readFile(`${root}/components/offline/OfflineModePanel.tsx`, "utf8"),
    readFile(`${root}/features/test-prep/client/offline-store.ts`, "utf8"),
  ]);
  const batchWrite = panel.indexOf("await saveQuestions(manifest.course.id, section.key, payload.questions)");
  const publish = panel.indexOf("await saveSetting(`offline-section:${section.key}`, {");
  const prune = panel.indexOf("await removeRecords(obsolete.map((record) => record.id))");
  assert.ok(batchWrite >= 0 && batchWrite < publish && publish < prune);
  assert.match(store, /if \(!sectionSetting\) return \[\]/);
});

test("local completed attempt is removed only after an acknowledged cloud record", async () => {
  const [sync, store] = await Promise.all([
    readFile(`${root}/features/test-prep/client/offline-sync.ts`, "utf8"),
    readFile(`${root}/features/test-prep/client/offline-store.ts`, "utf8"),
  ]);
  assert.ok(sync.indexOf("if (payload.synced !== true") < sync.indexOf("await removeAttemptAfterSync(attempt, payload.test.id)"));
  assert.match(store, /database\.transaction\(\[RECORDS_STORE, EVENTS_STORE, SETTINGS_STORE\], "readwrite"\)/);
  assert.match(store, /id: `synced-attempt:\$\{attempt\.id\}`/);
});

test("offline records stay hidden when another signed-in account uses the same browser profile", async () => {
  const [panel, page, store] = await Promise.all([
    readFile(`${root}/components/offline/OfflineModePanel.tsx`, "utf8"),
    readFile(`${root}/app/(site)/offline/page.tsx`, "utf8"),
    readFile(`${root}/features/test-prep/client/offline-store.ts`, "utf8"),
  ]);
  assert.match(page, /<OfflineModePanel locale=\{locale\} userId=\{user\.id\}/);
  assert.match(panel, /preference\.ownerUserId !== userId/);
  assert.match(panel, /ownerMismatch && <div role="alert"/);
  assert.match(store, /ownerUserId: string/);
});
