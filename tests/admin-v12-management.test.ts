import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const read = (path: string) => fs.readFileSync(path, "utf8");

test("admin date picker always uses the Gregorian calendar", () => {
  const source = read("components/admin/AdminDateField.tsx");
  assert.match(source, /ar-SA-u-ca-gregory-nu-latn/);
  assert.doesNotMatch(source, /ar-SA-u-nu-latn/);
});

test("quick and mock curriculum settings live in question-bank management", () => {
  const bank = read("app/admin/(panel)/courses/[courseId]/test-bank/page.tsx");
  const settings = read("app/admin/(panel)/courses/[courseId]/settings/page.tsx");
  const actions = read("actions/admin/courses/write.ts");
  assert.match(bank, /quickTestCurriculumGroupId/);
  assert.match(bank, /mockTestCurriculumGroupId/);
  assert.doesNotMatch(settings, /quickTestCurriculumGroupId/);
  assert.doesNotMatch(settings, /mockTestCurriculumGroupId/);
  assert.match(actions, /formData\.has\("quickTestCurriculumGroupId"\)/);
  assert.match(actions, /updateCourseTestBankSettings/);
});

test("revoking course access removes the enrollment instead of leaving an inactive purchase", () => {
  const action = read("actions/admin/enrollments/write.ts");
  assert.match(action, /ADMIN_REVOKE_ENROLLMENT/);
  assert.match(action, /prisma\.activatedCourses\.delete/);
});

test("book upload and ordering support drag and drop", () => {
  const picker = read("components/admin/BookFilePicker.tsx");
  const books = read("app/admin/(panel)/courses/[courseId]/books/page.tsx");
  const sortable = read("components/admin/AdminSortableRow.tsx");
  assert.match(picker, /onDrop=\{acceptDrop\}/);
  assert.match(books, /kind="book"/);
  assert.match(sortable, /reorderCurriculumBooks/);
});

test("student security can block question sending across accessible courses", () => {
  const page = read("app/admin/(panel)/students/[studentId]/page.tsx");
  const action = read("actions/admin/enrollments/write.ts");
  assert.match(page, /setStudentQuestionPermissionAllCourses/);
  assert.match(action, /ADMIN_UPDATE_STUDENT_QUESTION_PERMISSION/);
});

test("new nested admin pages reuse the shared back-button pattern", () => {
  const shared = read("components/admin/AdminBackButton.tsx");
  assert.match(shared, /variant="outline"/);
  assert.match(shared, /ArrowRight/);
  for (const page of [
    "app/admin/(panel)/courses/[courseId]/lessons/[lessonId]/page.tsx",
    "app/admin/(panel)/courses/[courseId]/explanations/[curriculumId]/page.tsx",
    "app/admin/(panel)/courses/[courseId]/test-bank/[curriculumId]/page.tsx",
  ]) assert.match(read(page), /AdminBackButton/, page);
});

test("course list in the admin sidebar remains distinguishable when names are long", () => {
  const sidebar = read("components/admin/AdminSidebar.tsx");
  assert.match(sidebar, /course\.shortCode/);
  assert.match(sidebar, /whitespace-normal break-words/);
});
