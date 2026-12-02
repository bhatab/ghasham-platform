import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

test("study timer shows statistics automatically and synchronizes completed sessions to the server", () => {
  assert.equal(existsSync(join(root, "app/(site)/tools/study-timer/page.tsx")), true);
  const dashboard = read("app/(site)/tools/page.tsx");
  const timer = read("components/tools/StudyTimer.tsx");
  assert.match(dashboard, /\/tools\/study-timer/);
  assert.match(timer, /pomodoro: \{ focus: 25, break: 5 \}/);
  assert.match(timer, /focus: \{ focus: 50, break: 10 \}/);
  assert.match(timer, /deep: \{ focus: 90, break: 15 \}/);
  assert.match(timer, /customFocusMinutes: 45/);
  assert.match(timer, /window\.setInterval/);
  assert.match(timer, /useReducer/);
  assert.match(timer, /fetch\("\/api\/tools\/study-timer\/sessions"/);
  assert.doesNotMatch(timer, /localStorage|statsToggle|todayProgress|streakDays/);
  assert.match(read("app/api/tools/study-timer/sessions/route.ts"), /studySession\.upsert/);
  assert.match(timer, /TreePine/);
});


test("study timer follows the compact feedback and auto-continues between phases", () => {
  const timer = read("components/tools/StudyTimer.tsx");
  const ar = read("messages/ar.json");
  assert.match(timer, /running: state\.running/);
  assert.doesNotMatch(timer, /runningHint|pausedHint/);
  assert.doesNotMatch(timer, /nextBreak|nextFocus|privacyNote/);
  assert.match(timer, /Math\.floor\(state\.focusedSeconds \/ 60\)/);
  assert.match(timer, /webkit-inner-spin-button/);
  assert.match(timer, /key === "custom" \? t\("presets\.custom"\) : t\("presetMinutes"/);
  assert.match(ar, /"completedSessions": "الجولات المكتملة"/);
  assert.match(ar, /"focusedMinutes": "وقت المذاكرة"/);
  assert.match(ar, /"minuteUnit": "دقيقة"/);
});


test("study timer preset cards show only durations except custom label", () => {
  const timer = read("components/tools/StudyTimer.tsx");
  assert.match(timer, /key === "custom" \? t\("presets\.custom"\) : t\("presetMinutes"/);
  assert.doesNotMatch(timer, /mt-1 block text-xs font-bold text-muted-foreground.*presets/);
});
