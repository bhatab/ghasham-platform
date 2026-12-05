import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import sharp from "sharp";
import { composeStoreCover, squareStoreImage } from "../lib/store-images.ts";
import { parseWeightedRuleWeights } from "../lib/weighted-rule-validation.ts";
import { PDFDocument } from "pdf-lib";
import { limitedSamplePdf } from "../lib/store-pdf-samples.ts";
import { readStoreCoverImage } from "../lib/store-cover-validation.ts";

test("product cover composition and score image normalization produce square images", async () => {
  const red = new Uint8Array(await sharp({create:{width:40,height:80,channels:3,background:"red"}}).png().toBuffer());
  const blue = new Uint8Array(await sharp({create:{width:80,height:40,channels:3,background:"blue"}}).png().toBuffer());
  const cover = await composeStoreCover([red,blue,red,blue,red,blue,red,blue]);
  const square = await squareStoreImage(red);
  assert.deepEqual([ (await sharp(cover).metadata()).width, (await sharp(cover).metadata()).height ], [1200,1200]);
  assert.deepEqual([ (await sharp(square).metadata()).width, (await sharp(square).metadata()).height ], [1200,1200]);
  await assert.rejects(() => composeStoreCover([red, blue]), /Eight book covers/);
});

test("course cover slots stay separate from book PDFs and preserve unresolved old covers", () => {
  const migration = readFileSync(new URL("../prisma/migrations/20261205020000_store_cover_slots/migration.sql", import.meta.url), "utf8");
  const action = readFileSync(new URL("../actions/admin/store-covers.ts", import.meta.url), "utf8");
  assert.match(migration, /CROSS JOIN \(SELECT 'FOUNDATION'/);
  assert.match(migration, /HAVING COUNT\(\*\) = 1/);
  assert.match(migration, /s\.`coverData` IS NOT NULL/);
  assert.match(migration, /INSERT INTO `store_product_cover_reviews`/);
  assert.match(migration, /DROP TABLE `store_product_samples`/);
  assert.doesNotMatch(migration, /filePath|previewData/);
  assert.match(action, /coverData: null, coverMimeType: null/);
  assert.match(action, /manualCoverData/);
  assert.doesNotMatch(action, /storePdfSample|previewData|filePath/);
});

test("manual course image rejects wrong type, size, and dimensions", async () => {
  const image = async (width: number, height: number) => new File([await sharp({ create: { width, height, channels: 3, background: "#2563eb" } }).png().toBuffer()], "cover.png", { type: "image/png" });
  assert.equal((await readStoreCoverImage(await image(1200, 1000), 5_000_000, true)).error, "notSquare");
  assert.equal((await readStoreCoverImage(await image(1199, 1199), 5_000_000, true)).error, "tooSmall");
  assert.equal((await readStoreCoverImage(new File(["not a png"], "cover.png", { type: "image/png" }), 5_000_000, true)).error, "invalidImage");
  assert.equal((await readStoreCoverImage(new File([new Uint8Array(5_000_001)], "cover.png", { type: "image/png" }), 5_000_000, true)).error, "tooLarge");
  const valid = await readStoreCoverImage(await image(1300, 1300), 5_000_000, true);
  assert.equal(valid.error, undefined);
  assert.equal(valid.mimeType, "image/webp");
  assert.deepEqual([ (await sharp(valid.bytes).metadata()).width, (await sharp(valid.bytes).metadata()).height ], [1200, 1200]);
});

test("weighted rules reject invalid totals, blanks, and out of range weights", () => {
  assert.deepEqual(parseWeightedRuleWeights({highSchool:"30",qudurat:"30",tahsili:"40",step:"0"}),{highSchool:30,qudurat:30,tahsili:40,step:0});
  for (const values of [
    {highSchool:"30",qudurat:"30",tahsili:"39",step:"0"},
    {highSchool:"30",qudurat:"30",tahsili:"39.99",step:"0"},
    {highSchool:"",qudurat:"30",tahsili:"70",step:"0"},
    {highSchool:"-1",qudurat:"30",tahsili:"71",step:"0"},
    {highSchool:"NaN",qudurat:"30",tahsili:"70",step:"0"},
    {highSchool:"abc",qudurat:"30",tahsili:"70",step:"0"},
  ]) assert.equal(parseWeightedRuleWeights(values),null);
});

test("public book previews read only uploaded preview bytes", () => {
  const route = readFileSync(new URL("../app/api/store/samples/[sampleId]/route.ts",import.meta.url),"utf8");
  assert.match(route,/previewData/);
  assert.match(route,/storePdfSample/);
  assert.match(route,/isVisible: true/);
  assert.match(route,/isPublished: true/);
  assert.doesNotMatch(route,/resolveStoredBookPath|readFile/);
});

test("sample PDF limits pages on the server", async () => {
  const source = await PDFDocument.create();
  for (let index = 0; index < 4; index++) source.addPage();
  const bytes = await source.save();
  const onePage = await PDFDocument.load(await limitedSamplePdf(bytes, 1));
  const allPages = await PDFDocument.load(await limitedSamplePdf(bytes, 10));
  assert.equal(onePage.getPageCount(), 1);
  assert.equal(allPages.getPageCount(), 4);
});

test("legacy previews migrate from uploaded bytes, never from full book files", () => {
  const migration = readFileSync(new URL("../prisma/migrations/20261205010000_independent_store_pdf_samples/migration.sql", import.meta.url), "utf8");
  assert.match(migration, /s\.`previewData` IS NOT NULL/);
  assert.match(migration, /s\.`pageLimit`/);
  assert.match(migration, /b\.`subject`/);
  assert.doesNotMatch(migration, /filePath/);
});
