import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

function source(path: string) { return readFileSync(new URL(`../${path}`, import.meta.url), "utf8"); }

test("free content keeps only books, external explanations, and existing-course test sources", () => {
  const schema = source("prisma/schema.prisma");
  for (const model of ["FreeBook", "FreeExplanation", "FreeTestSource"]) assert.match(schema, new RegExp(`model ${model}`));
  assert.doesNotMatch(schema, /model FreeCurriculum|model FreeLesson|model FreePracticeQuestion/);
  assert.match(source("components/admin/AdminSidebar.tsx"), /\/admin\/free-content/);
  assert.match(source("app/admin/(panel)/free-content/page.tsx"), /FreeTestSourceAdminForm/);
  assert.equal(existsSync(new URL("../app/admin/(panel)/free-content/curricula", import.meta.url)), false);
});

test("free explanations use managed video lessons instead of external YouTube links", () => {
  const page = source("app/(site)/free-content/page.tsx");
  const admin = source("app/admin/(panel)/free-content/page.tsx");
  assert.match(page, /prisma\.freeExplanation\.findMany/);
  assert.match(page, /\/free-content\/explanations\//);
  assert.doesNotMatch(page, /explanation\.externalUrl/);
  assert.match(admin, /explanations\.manageLessons/);
  assert.match(source("prisma/schema.prisma"), /model FreeExplanationLesson/);
  assert.doesNotMatch(admin, /FreeCurriculumForm|FilePlus2|saveFreeLesson|saveFreeQuestion/);
});

test("free tests use only existing curricula and admin chooses course then curriculum", () => {
  const actions = source("actions/admin/free-content.ts");
  const forms = source("components/admin/free-content/FreeContentForms.tsx");
  const lib = source("lib/free-tests.ts");
  assert.match(actions, /courseId/);
  assert.match(actions, /curriculumGroupId/);
  assert.match(actions, /kind: "course_curriculum"/);
  assert.doesNotMatch(actions, /free_curriculum/);
  assert.match(forms, /name="courseId"/);
  assert.match(forms, /name="curriculumGroupId"/);
  assert.match(forms, /courses\.find\(\(course\) => course\.id === courseId\)/);
  assert.doesNotMatch(lib, /freePracticeQuestion|freeCurriculum/);
});

test("free tests are stateless and reuse the real runner components", () => {
  const build = source("app/api/free-content/tests/build/route.ts");
  const grade = source("app/api/free-content/tests/grade/route.ts");
  const lib = source("lib/free-tests.ts");
  const runner = source("components/tests/FreeTestRunner.tsx");
  assert.match(build, /buildFreeTest/);
  assert.match(grade, /gradeFreeTest/);
  assert.doesNotMatch(lib, /trainingTest\.(create|update)|TrainingTest/);
  assert.match(runner, /TrainingQuestionCard/);
  assert.match(runner, /QuestionNavigator/);
  assert.match(runner, /TrainingFinishReview/);
  assert.match(runner, /TrainingTestResult/);
  assert.match(runner, /TrainingToolsPanel/);
  assert.match(runner, /showCoach=\{false\}/);
  assert.doesNotMatch(runner, /coachEndpoint=/);
  assert.match(runner, /ReviewBoxCreateModal/);
  assert.match(runner, /notesPersistence="memory"/);
  assert.match(source("app/api/free-content/tests/[sourceId]/coach/route.ts"), /FREE_AI_UNAVAILABLE/);
  assert.doesNotMatch(source("app/api/free-content/tests/[sourceId]/coach/route.ts"), /practiceQuestion|trainingTestQuestion|trainingTest\.(create|update)/);
  assert.match(runner, /MOCK_TEST_SECTION_SECONDS/);
  assert.match(runner, /free-content\/tests\/grade/);
});

test("free page uses the normal title, separate test cards, and formal store CTA", () => {
  const page = source("app/(site)/free-content/page.tsx");
  const ar = source("messages/ar.json");
  assert.match(page, /text-3xl font-black leading-tight/);
  assert.doesNotMatch(page, /rounded-3xl border border-brand\/15 bg-gradient/);
  assert.match(page, /tests\.trainingTitle/);
  assert.match(page, /tests\.mockTitle/);
  assert.doesNotMatch(page, /books\.description|explanations\.description|tests\.description/);
  assert.match(ar, /"title": "المحتوى المجاني"/);
  assert.match(ar, /"storeButton": "الانتقال للمتجر"/);
});

test("paid students keep free-content browsing but free tests redirect to paid builders", () => {
  const guard = source("lib/free-content-access.ts");
  assert.match(guard, /activatedCourses\.findFirst/);
  assert.match(guard, /user\.permissions !== "0"/);
  assert.match(guard, /course: \{ isActive: true \}/);
  assert.match(guard, /redirect\(destination\)/);

  const rootPage = source("app/(site)/free-content/page.tsx");
  const sourcePage = source("app/(site)/free-content/tests/[sourceId]/page.tsx");
  const setupPage = source("app/(site)/free-content/tests/[sourceId]/[mode]/page.tsx");
  const runPage = source("app/free-tests/run/[sourceId]/[mode]/page.tsx");
  assert.doesNotMatch(rootPage, /redirectPaidStudentFromFreeContent/);
  assert.match(sourcePage, /redirectPaidStudentFromFreeContent\(user, "\/tests\/training\/new"\)/);
  assert.match(setupPage, /mode === "mock" \? "\/tests\/mock\/new" : "\/tests\/training\/new"/);
  assert.match(runPage, /mode === "mock" \? "\/tests\/mock\/new" : "\/tests\/training\/new"/);
  assert.match(rootPage, /activeCourseCount/);
  assert.match(rootPage, /showUpsell = !user \|\| activeCourseCount === 0/);
  assert.match(rootPage, /siteConfig\.storeUrl/);
});

test("free books force admin to choose upload or external URL", () => {
  const form = source("components/admin/free-content/FreeContentForms.tsx");
  const action = source("actions/admin/free-content.ts");
  assert.match(form, /sourceType/);
  assert.match(form, /value="upload"/);
  assert.match(form, /value="external"/);
  assert.match(action, /sourceType !== "upload" && sourceType !== "external"/);
});

test("header routes free content to the dedicated section", () => {
  assert.match(source("components/header.tsx"), /freeContent: "\/free-content"/);
});
