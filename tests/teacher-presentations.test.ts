import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { PDFDocument } from "pdf-lib";

import { MAX_PRESENTATION_BYTES, validatePresentationPdf } from "../features/teacher-resources/model/presentation-pdf.ts";

const source = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("teacher presentation accepts a real PDF and stores a safe filename", async () => {
  const pdf = await PDFDocument.create();
  pdf.addPage();
  const bytes = await pdf.save();
  const result = await validatePresentationPdf(new File([new Uint8Array(bytes)], "lesson/\u202eanswer.pdf", { type: "application/pdf" }));
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.fileName, "lesson__answer.pdf");
  assert.deepEqual(result.bytes, bytes);
});

test("teacher presentation rejects missing, oversized, mislabeled and malformed files", async () => {
  assert.equal(MAX_PRESENTATION_BYTES, 20 * 1024 * 1024);
  assert.deepEqual(await validatePresentationPdf(null), { ok: false, error: "FILE_REQUIRED" });
  const oversized = new File([new Uint8Array(MAX_PRESENTATION_BYTES + 1)], "large.pdf", { type: "application/pdf" });
  assert.deepEqual(await validatePresentationPdf(oversized), { ok: false, error: "FILE_TOO_LARGE" });
  assert.deepEqual(await validatePresentationPdf(new File(["not pdf"], "notes.txt", { type: "text/plain" })), { ok: false, error: "INVALID_PDF" });
  assert.deepEqual(await validatePresentationPdf(new File(["%PDF-broken"], "broken.pdf", { type: "application/pdf" })), { ok: false, error: "INVALID_PDF" });
});

test("presentation mutations check course edit scope and refresh admin and teacher views", () => {
  const actions = source("actions/admin/teacher-resources.ts");
  const manager = source("components/admin/LessonPresentationsManager.tsx");
  const teacherFile = source("app/api/teacher/presentations/[presentationId]/route.ts");
  assert.match(actions, /getAdminCourseActor\(lesson\.section\.curriculum\.courseId, \{ permission: "COURSES_EDIT" \}\)/);
  assert.match(actions, /revalidatePath\(`\/admin\/courses\/\$\{courseId\}\/lessons\/\$\{curriculumId\}`\)/);
  assert.match(actions, /revalidatePath\("\/teacher"\)/);
  assert.match(actions, /error: "STORAGE_FAILED"/);
  assert.match(manager, /autoCloseOnSubmit=\{false\}/);
  assert.match(manager, /BookFilePicker/);
  assert.match(teacherFile, /hasTeacherScope\(user\.phone, item\.lesson\.section\.curriculum\.courseId, item\.lesson\.section\.curriculum\.subject\)/);
});
