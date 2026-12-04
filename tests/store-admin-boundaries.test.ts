import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import sharp from "sharp";
import { composeStoreCover, squareStoreImage } from "../lib/store-images.ts";
import { parseWeightedRuleWeights } from "../lib/weighted-rule-validation.ts";

test("product cover composition and score image normalization produce square images", async () => {
  const red = new Uint8Array(await sharp({create:{width:40,height:80,channels:3,background:"red"}}).png().toBuffer());
  const blue = new Uint8Array(await sharp({create:{width:80,height:40,channels:3,background:"blue"}}).png().toBuffer());
  const cover = await composeStoreCover([red,blue]);
  const square = await squareStoreImage(red);
  assert.deepEqual([ (await sharp(cover).metadata()).width, (await sharp(cover).metadata()).height ], [1200,1200]);
  assert.deepEqual([ (await sharp(square).metadata()).width, (await sharp(square).metadata()).height ], [1200,1200]);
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
  assert.doesNotMatch(route,/resolveStoredBookPath|readFile/);
});
