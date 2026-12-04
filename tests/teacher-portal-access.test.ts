import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { uniqueTeacherScopes } from "../lib/teacher-scopes.ts";

const read = (path: string) => readFileSync(path, "utf8");

test("duplicate assignments collapse by course and subject without collapsing other scopes", () => {
  const scopes = uniqueTeacherScopes([
    { courseId: "a", subject: "math", course: { shortCode: "AN2026" } },
    { courseId: "a", subject: "math", course: { shortCode: "AN2026" } },
    { courseId: "a", subject: "physics", course: { shortCode: "AN2026" } },
    { courseId: "b", subject: "math", course: { shortCode: "EN2026" } },
    { courseId: "b", subject: null, course: { shortCode: "EN2026" } },
  ]);
  assert.deepEqual(scopes, [
    { courseId: "a", subject: "math", shortCode: "AN2026" },
    { courseId: "a", subject: "physics", shortCode: "AN2026" },
    { courseId: "b", subject: "math", shortCode: "EN2026" },
  ]);
  assert.deepEqual(uniqueTeacherScopes([]), []);
});

test("teacher authorization is based on a current active assignment and active course", () => {
  const access = read("lib/teacher-access.ts");
  assert.match(access, /phone,\s*isActive: true,\s*subject: \{ not: null \},\s*course: \{ isActive: true \}/);
  assert.match(access, /\.\.\.activeTeacherAssignment\(phone\), courseId, subject/);
  const layout = read("app/(site)/layout.tsx");
  const header = read("components/header.tsx");
  assert.match(layout, /hasTeacherAssignment\(user\.phone\)/);
  assert.match(header, /\{isTeacher && <DropdownMenuItem onSelect=\{\(\) => router\.push\("\/teacher"\)\}/);
  assert.ok(header.indexOf('t("manageDevices")') < header.indexOf('t("teacherPortal")'));
});

test("direct teacher pages and each protected file path verify the requested scope", () => {
  const portal = read("app/(site)/teacher/page.tsx");
  const videoPage = read("app/(site)/teacher/videos/[videoId]/page.tsx");
  const presentation = read("app/api/teacher/presentations/[presentationId]/route.ts");
  const book = read("app/api/files/books/[bookId]/[fileName]/route.ts");
  const playback = read("app/api/media/lesson-videos/[videoId]/playback/route.ts");
  const teacherGrant = read("app/api/media/teacher-grant/route.ts");
  assert.match(portal, /if \(!user\) redirect\("\/login"\)/);
  assert.match(portal, /if \(!scopes\.length\) notFound\(\)/);
  assert.match(videoPage, /hasTeacherScope\(user\.phone, curriculum\.courseId, curriculum\.subject\)/);
  assert.match(presentation, /hasTeacherScope\(user\.phone, item\.lesson\.section\.curriculum\.courseId, item\.lesson\.section\.curriculum\.subject\)/);
  assert.match(book, /hasTeacherScope\(user\.phone, book\.courseId, book\.subject\)/);
  assert.match(playback, /hasTeacherScope\(user\.phone, courseId, video!\.lesson\.section\.curriculum\.subject\)/);
  assert.match(playback, /teacherGrant = \{ userId: user\.id, courseId, subject:/);
  assert.match(teacherGrant, /hasTeacherScope\(user\.phone, courseId, subject as BookSubject\)/);
  assert.match(portal, /scopes\.map\(\(\{ courseId, subject \}\)/);
  assert.match(portal, /resource\.courseId === courseId && resource\.subject === scope\.subject/);
});
