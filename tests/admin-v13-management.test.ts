import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (path: string) => fs.readFileSync(path, "utf8");

test("telegram upload service lets React choose multipart encoding for server actions", () => {
  const page = read("app/admin/(panel)/settings/telegram/[botId]/page.tsx");
  assert.doesNotMatch(
    page,
    /action=\{saveTelegramUploadServiceForm\}[^>]*encType=/,
  );
});

test("telegram admin shows the actual Telegram username as an openable bot link", () => {
  const settings = read("app/admin/(panel)/settings/page.tsx");
  assert.match(settings, /https:\/\/t\.me\/\$\{bot\.username\}/);
});

test("admin sidebar removes course short codes and keeps competition inside courses", () => {
  const sidebar = read("components/admin/AdminSidebar.tsx");
  assert.doesNotMatch(sidebar, /\{course\.shortCode\}<\/span>/);
  assert.match(
    sidebar,
    /href: `\/admin\/courses\/\$\{currentCourse\.id\}\/competition`/,
  );
});

test("course date picker supports fast Gregorian month and year navigation", () => {
  const picker = read("components/admin/AdminDateField.tsx");
  assert.match(picker, /type CalendarView = "days" \| "months" \| "years"/);
  assert.match(picker, /setView\("months"\)/);
  assert.match(picker, /setView\("years"\)/);
  assert.match(picker, /u-ca-gregory/);
});

test("course settings use a spinner-free year field and full-width save action", () => {
  const settings = read(
    "app/admin/(panel)/courses/[courseId]/settings/page.tsx",
  );
  assert.match(settings, /name="year" type="text" inputMode="numeric"/);
  assert.match(settings, /type="submit" color="brand" className="w-full"/);
});

test("course student actions include course-specific statistics and menus allow long labels", () => {
  const page = read("app/admin/(panel)/courses/[courseId]/students/page.tsx");
  const menu = read("components/admin/AdminActionsMenu.tsx");
  assert.match(page, /courseStudentStats/);
  assert.ok(
    fs.existsSync(
      "app/admin/(panel)/courses/[courseId]/students/[studentId]/page.tsx",
    ),
  );
  assert.match(menu, /w-60 min-w-60/);
  assert.match(menu, /whitespace-normal/);
});

test("competition admin supports banning point adjustments season reset and PNG snapshots", () => {
  const schema = read("prisma/schema.prisma");
  const actions = read("actions/admin/competition.ts");
  const page = read("app/admin/(panel)/competition/page.tsx");
  const snapshot = read("components/admin/competition/CompetitionSnapshot.tsx");
  assert.match(schema, /competitionBanned\s+Boolean\s+@default\(false\)/);
  assert.match(actions, /adjustCompetitionPoints/);
  assert.match(actions, /setCompetitionBan/);
  assert.match(actions, /resetCompetitionSeason/);
  assert.match(page, /CompetitionSnapshot/);
  assert.match(snapshot, /html2canvas-pro/);
  assert.match(snapshot, /\["1","3","5","10"\]/);
});

test("public leaderboard excludes competition-banned students", () => {
  const xp = read("lib/xp.ts");
  assert.match(xp, /competitionBanned: false/);
  assert.match(xp, /u\.competitionBanned = 0/);
});
