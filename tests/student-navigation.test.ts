import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = process.cwd();
const read = (path: string) => readFile(`${root}/${path}`, "utf8");

test("signed-in course navigation is personal and guest navigation only offers Shop and Free Content", async () => {
  const [header, layout, messages, arabicMessages] = await Promise.all([
    read("components/header.tsx"),
    read("app/(site)/layout.tsx"),
    read("messages/en.json").then(JSON.parse),
    read("messages/ar.json").then(JSON.parse),
  ]);
  assert.match(header, /user && hasActiveCourse \? <>/);
  assert.match(header, /user && hasActiveCourse/);
  assert.match(header, /\{t\("shop"\)\}/);
  assert.match(header, /\{t\("freeContent"\)\}/);
  assert.match(header, /fixed inset-x-0 bottom-0/);
  assert.match(header, /grid-cols-6/);
  assert.match(header, /setMobileTestsOpen/);
  assert.match(header, /setMobilePublicNavOpen/);
  assert.doesNotMatch(header, /shopAndFree/);
  assert.match(header, /plans: "\/plans"/);
  assert.match(header, /futureLinks\.plans/);
  assert.match(header, /t\("plans"\)/);
  assert.match(header, /ref=\{mobilePublicNavRef\}[^\n]*aria-hidden=\{!mobilePublicNavOpen\}/);
  assert.match(header, /document\.addEventListener\("pointerdown", onPointerDown\)/);
  assert.match(header, /transition duration-200 ease-out/);
  assert.match(header, /t\("trainingTests"\)/);
  assert.match(header, /t\("simulatedTests"\)/);
  assert.match(header, /learningContent/);
  assert.match(header, /href="\/store"/);
  assert.match(layout, /Header user=\{user\} hasActiveCourse=\{Boolean\(selectedCourse\)\}/);
  assert.match(header, /finally \{\s*setLogoutPending\(false\)/);
  assert.equal(messages.Header.books, "My Box");
  assert.equal(messages.Header.lessons, "My Lessons");
  assert.equal(messages.Header.tests, "My Tests");
  assert.equal(messages.Header.competition, "My Progress");
  assert.equal(messages.Header.tools, "My Tools");
  assert.equal(arabicMessages.Header.books, "كتبي");
  assert.equal(arabicMessages.Header.lessons, "دروسي");
  assert.equal(arabicMessages.Header.plans, "خططي");
  assert.equal(arabicMessages.Header.tests, "اختباراتي");
  assert.equal(arabicMessages.Header.competition, "تقدمي");
  assert.equal(arabicMessages.Header.tools, "أدواتي");
});

test("online navigation stays client-side and offline navigation can use the cached document shell", async () => {
  const [link, header, offlinePage] = await Promise.all([
    read("components/OfflineAwareLink.tsx"),
    read("components/header.tsx"),
    read("app/(site)/offline/page.tsx"),
  ]);
  assert.match(link, /import Link from "next\/link"/);
  assert.match(link, /navigator\.onLine/);
  assert.match(link, /window\.location\.assign/);
  assert.match(header, /if \(navigator\.onLine\) router\.push\("\/offline"\)/);
  assert.doesNotMatch(offlinePage, /getSelectedCourse|redirect\("\/my-content"\)/);
  assert.doesNotMatch(offlinePage, /user\.isAdmin \|\| user\.permissions/);
});

test("protected student destinations route accounts without an active course to My Educational Content", async () => {
  const paths = [
    "app/(site)/books/page.tsx",
    "app/(site)/lessons/page.tsx",
    "app/(site)/competition/page.tsx",
    "app/(site)/tests/training/page.tsx",
    "app/(site)/tests/mock/page.tsx",
    "app/(site)/tools/page.tsx",
    "app/(site)/tools/study-timer/page.tsx",
    "app/(site)/tools/weighted-grade/page.tsx",
  ];
  for (const path of paths) {
    const source = await read(path);
    assert.match(source, /if \(!selectedCourse\) redirect\("\/my-content"\)/, path);
  }
});

test("My Educational Content has no helper paragraph and includes a Shop action when empty", async () => {
  const [page, content, footer, plans] = await Promise.all([
    read("app/(site)/my-content/page.tsx"),
    read("components/courses/MyEducationalContent.tsx"),
    read("components/Footer.tsx"),
    read("app/(site)/plans/page.tsx"),
  ]);
  assert.doesNotMatch(page, /t\("description"\)/);
  assert.match(content, /labels\.noCourses/);
  assert.match(content, /href=\{storeUrl\}/);
  assert.match(footer, /logo-white\.svg.*dark:block/);
  assert.match(plans, /return null/);
});

test("offline panel keeps books internal and presents grouped question downloads with storage progress", async () => {
  const panel = await read("components/offline/OfflineModePanel.tsx");
  assert.match(panel, /StorageMeter/);
  assert.match(panel, /dir="rtl" className="mt-4 h-3/);
  assert.match(panel, /ProgressBar progress=\{progress\}/);
  assert.match(panel, /downloadAllQuestionGroups/);
  assert.match(panel, /removeQuestionGroup/);
  assert.doesNotMatch(panel, /t\("books"\)|t\("checkUpdates"\)|t\("estimatedDownload"\)|t\("activeExam"\)|t\("noAttempts"\)/);
});

test("offline practice launches from the normal training-tests page and mock tests explain their offline limit", async () => {
  const [dashboard, entry, mock, worker] = await Promise.all([
    read("components/tests/TrainingTestsDashboard.tsx"),
    read("components/tests/OfflineExamAccess.tsx"),
    read("components/tests/MockTestsDashboard.tsx"),
    read("public/service-worker.js"),
  ]);
  assert.match(dashboard, /<OfflineExamAccess userId=\{userId\} \/>/);
  assert.match(entry, /readQuestionBank\(section\.key\)/);
  assert.match(entry, /saveAttempt\(attempt, \{ type: "start"/);
  assert.match(entry, /<OfflineTestRunner/);
  assert.doesNotMatch(await read("components/offline/OfflineModePanel.tsx"), /startPractice\(/);
  assert.match(mock, /offlineUnavailable/);
  assert.match(worker, /"\/tests\/training", "\/tests\/mock"/);
  assert.match(worker, /matchAll\(\/\(\?:src\|href\)/);
});

test("the regular app stays available offline and online-only pages use the platform's localized notice", async () => {
  const [worker, guard, profile, books, lessons, competition, experience, mock, panel, html] = await Promise.all([
    read("public/service-worker.js"),
    read("components/offline/OfflinePageGuard.tsx"),
    read("app/(site)/profile/page.tsx"),
    read("app/(site)/books/page.tsx"),
    read("app/(site)/lessons/page.tsx"),
    read("app/(site)/competition/page.tsx"),
    read("components/competition/CompetitionExperience.tsx"),
    read("components/tests/MockTestsDashboard.tsx"),
    read("components/offline/OfflineModePanel.tsx"),
    read("public/offline-shell.html"),
  ]);
  assert.match(worker, /"\/profile", "\/competition"/);
  assert.match(worker, /offline-unavailable\?target=/);
  assert.match(guard, /policy === "profile"/);
  assert.match(profile, /OfflinePageGuard policy="profile"/);
  assert.match(books, /OfflinePageGuard policy="books"/);
  assert.match(lessons, /OfflinePageGuard policy="lessons"/);
  assert.match(competition, /<CompetitionExperience profile=\{profile\} leaderboard=\{leaderboard\} userId=\{user.id\}/);
  assert.match(experience, /OfflinePageGuard policy="leaderboard"/);
  assert.match(mock, /OfflineExamAccess userId=\{userId\} mode="mock"/);
  assert.match(worker, /"\/free-content"/);
  assert.match(panel, /from "@\/components\/ui\/Dialog"/);
  assert.doesNotMatch(panel, /window\.confirm|PURGE_PRIVATE_SHELLS/);
  assert.doesNotMatch(html, /offline mode needs to be enabled first|Reconnect and open your account menu/i);
});
