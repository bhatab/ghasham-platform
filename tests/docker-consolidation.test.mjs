import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

function read(path) { return readFileSync(new URL(`../${path}`, import.meta.url), "utf8"); }

test("a single service owns the three servers and a persistent volume", () => {
  const compose = read("compose.yaml");
  const entrypoint = read("docker/entrypoint.sh");
  assert.match(compose, /^services:\n  ghasham:\n/m);
  assert.doesNotMatch(compose, /^  (redis|db|mariadb|web):/m);
  assert.match(compose, /ghasham-data:\/data/);
  assert.match(entrypoint, /mariadbd --user=mysql/);
  assert.match(entrypoint, /gosu app redis-server/);
  assert.match(entrypoint, /gosu app node \/app\/server.js/);
  assert.match(entrypoint, /migrate deploy/);
  assert.match(entrypoint, /wait -n/);
});

test("private image routes use one secured response helper", () => {
  const helper = read("lib/http/private-image.ts");
  assert.match(helper, /X-Content-Type-Options/);
  assert.match(helper, /image\/png/);
  for (const path of [
    "app/api/tests/training/[testId]/questions/[questionId]/image/route.ts",
    "app/api/tests/review-boxes/[boxId]/questions/[questionId]/image/route.ts",
    "app/api/tools/questions/[questionId]/image/route.ts",
    "app/api/analytics/questions/[questionId]/image/route.ts",
  ]) assert.match(read(path), /privateImageResponse\(/);
});

test("shared record details replace duplicate local components", () => {
  assert.match(read("components/admin/RecordDetail.tsx"), /function RecordDetail\(/);
  for (const path of [
    "app/admin/(panel)/students/[studentId]/page.tsx",
    "app/admin/(panel)/students/pending/[pendingId]/page.tsx",
  ]) {
    assert.match(read(path), /RecordDetail as Detail/);
    assert.doesNotMatch(read(path), /function Detail\(/);
  }
});
