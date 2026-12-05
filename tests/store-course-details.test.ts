import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { deriveStoreCourseDetails } from "../lib/store-course-details.ts";

test("planned books, available PDFs, teachers and online tests reflect course records", () => {
  const details = deriveStoreCourseDetails({
    books: [],
    curricula: [
      { name: "Math curriculum", subject: "math", hasBooks: true, bookVisible: true, hasOnlineTests: true, book: { title: "Math book", filePath: "/math.pdf", isVisible: true } },
      { name: "Physics book soon", subject: "physics", hasBooks: true, bookVisible: true, hasOnlineTests: false, book: null },
      { name: "Hidden", subject: "chemistry", hasBooks: true, bookVisible: false, hasOnlineTests: false, book: null },
    ],
    instructors: [
      { name: "Math teacher", phone: "0501", subject: "math" },
      { name: "Math teacher duplicate", phone: "0501", subject: "math" },
      { name: "Physics teacher", phone: "0502", subject: "physics" },
    ],
  });
  assert.deepEqual(details.books, [
    { subject: "math", title: "Math book", available: true },
    { subject: "physics", title: "Physics book soon", available: false },
  ]);
  assert.equal(details.availableCount, 1);
  assert.equal(details.instructors.length, 2);
  assert.equal(details.instructorCount, 2);
  assert.equal(details.onlineTests, true);
});

test("course code edits update the current product while checkout snapshots the derived title", () => {
  const courseAction = readFileSync("actions/admin/courses/write.ts", "utf8");
  const checkout = readFileSync("actions/store/checkout.ts", "utf8");
  const store = readFileSync("app/(site)/store/page.tsx", "utf8");
  assert.match(courseAction, /tx\.storeProduct\.updateMany\(\{ where: \{ courseId \}, data: \{ titleAr: title, titleEn: title \} \}\)/u);
  assert.match(checkout, /productTitle, courseShortCode: product\.course\.shortCode/u);
  assert.doesNotMatch(courseAction, /storeOrder\.updateMany/u);
  assert.match(store, /status: "ON"/u);
  assert.match(store, /hasOnlineTests/u);
});
