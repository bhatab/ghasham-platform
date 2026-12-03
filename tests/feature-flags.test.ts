import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { decideFeatureFlag } from "../lib/feature-flags-core.ts";

const source = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("feature flag off and on modes are global and fail safely", () => {
  assert.deepEqual(decideFeatureFlag({ key: "new_dashboard", status: "OFF", betaPercent: 100, variantAPercent: 50 }, "user-1"), { enabled: false, variant: null });
  assert.deepEqual(decideFeatureFlag({ key: "new_dashboard", status: "ON", betaPercent: 0, variantAPercent: 0 }, null), { enabled: true, variant: null });
  assert.deepEqual(decideFeatureFlag({ key: "new_dashboard", status: "BETA", betaPercent: 100, variantAPercent: 50 }, null), { enabled: false, variant: null });
});

test("beta cohorts and A/B variants are stable and honor configured percentages", () => {
  const config = { key: "student_onboarding_v2", status: "BETA" as const, betaPercent: 40, variantAPercent: 25 };
  const decisions = Array.from({ length: 10_000 }, (_, index) => decideFeatureFlag(config, `student-${index}`));
  const enabled = decisions.filter((decision) => decision.enabled);
  const variantA = enabled.filter((decision) => decision.variant === "A");
  assert.ok(enabled.length > 3_800 && enabled.length < 4_200);
  assert.ok(variantA.length > enabled.length * 0.20 && variantA.length < enabled.length * 0.30);
  for (const index of [0, 1, 5_000, 9_999]) {
    assert.deepEqual(decideFeatureFlag(config, `student-${index}`), decisions[index]);
  }
});

test("feature flags are managed by authorized admin actions and have a server evaluation service", () => {
  const action = source("actions/admin/feature-flags.ts");
  const flags = source("lib/feature-flags.ts");
  const adminPage = source("app/admin/(panel)/settings/features/page.tsx");
  assert.match(action, /getAdminActor\(\{ permission: "SETTINGS_EDIT" \}\)/);
  assert.match(action, /betaPercent < 0 \|\| betaPercent > 100/);
  assert.match(flags, /decideFeatureFlag\(flag, userId\)/);
  assert.match(adminPage, /value="OFF"/);
  assert.match(adminPage, /value="ON"/);
  assert.match(adminPage, /value="BETA"/);
});

test("free content never exposes an AI coach", () => {
  const freeCoach = source("app/api/free-content/tests/[sourceId]/coach/route.ts");
  assert.match(freeCoach, /FREE_AI_UNAVAILABLE/);
  assert.doesNotMatch(freeCoach, /completeAiChat|reserveAiTokens/);
});

test("course access is stored as normalized pending-course rows", () => {
  const schema = source("prisma/schema.prisma");
  const access = source("actions/admin/access/write.ts");
  const registration = source("features/auth/actions/registration-actions.ts");
  const migration = source("prisma/migrations/20261203190000_feature_flags_allowlist_analytics/migration.sql");
  assert.match(schema, /model KnownAllowedCourse/);
  assert.doesNotMatch(schema, /courseShortCode\s+String\s*\n/);
  assert.match(access, /knownAllowedCourse\.createMany/);
  assert.match(registration, /courses: \{ select: \{ courseShortCode: true \} \}/);
  assert.match(migration, /INSERT INTO `known_allowed_courses`[\s\S]*DROP COLUMN `courseShortCode`/);
});
