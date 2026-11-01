import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

function source(path: string) {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

test("training dashboard analytics card is a clean full-height answer-accuracy metric", () => {
  const page = source("app/(site)/tests/training/page.tsx");
  const dashboard = source("components/tests/TrainingTestsDashboard.tsx");
  assert.match(page, /getStudentAnalytics/);
  assert.match(page, /analyticsSummary=\{\{/);
  assert.match(dashboard, /AccuracyGauge/);
  assert.match(dashboard, /analyticsSummary\.accuracy/);
  assert.match(dashboard, /analyticsAccuracyGauge/);
  assert.match(dashboard, /flex h-full flex-col overflow-hidden/);
  assert.match(dashboard, /h-2\.5 w-full overflow-hidden rounded-full bg-muted/);
  assert.doesNotMatch(dashboard, /size-40|bg-gradient-to-b|drop-shadow|shadow-\[/);
  assert.doesNotMatch(dashboard, /analyticsEntries/);
  assert.doesNotMatch(dashboard, /analyticsSummary\.scoreTrend/);
  assert.doesNotMatch(dashboard, /analyticsSummary\.topRepeatedSubject/);
});

test("history and review boxes retain the shared dashboard empty-state pattern", () => {
  const dashboard = source("components/tests/TrainingTestsDashboard.tsx");
  assert.match(dashboard, /entries\.length === 0/);
  assert.match(dashboard, /DashboardEmptyState/);
  assert.match(dashboard, /key === "history"/);
  assert.match(dashboard, /key === "reviewBoxes"/);
  assert.match(dashboard, /analyticsEmptyTitle/);
  const emptyState = dashboard.slice(dashboard.indexOf("function DashboardEmptyState"), dashboard.indexOf("function QuickRootButton"));
  assert.doesNotMatch(emptyState, /<Icon/);
  assert.doesNotMatch(emptyState, /size-10 place-items-center rounded-xl bg-muted/);
});

test("analytics page follows the simple test-area card language", () => {
  const analytics = source("app/(site)/analytics/page.tsx");
  assert.match(analytics, /container mx-auto max-w-7xl px-5 py-10 lg:px-8/);
  assert.match(analytics, /rounded-2xl border border-border bg-card/);
  assert.doesNotMatch(analytics, /rounded-3xl/);
});
