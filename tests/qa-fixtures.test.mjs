import assert from "node:assert/strict";
import test from "node:test";
import { buildQuestion, courseShortCode, samplePhone, videoIds, buildSubjectQuestion } from "../scripts/qa/fixtures.mjs";
import { diagramPng } from "../scripts/qa/diagram.mjs";
import { inflateSync } from "node:zlib";

test("QA course codes follow the application exam/session/year naming contract", () => {
  const codes = new Set();
  for (let i = 0; i < 200; i += 1) {
    const code = courseShortCode(codes);
    assert.match(code, /^[AE][EN]\d{4}$/u);
    assert.equal(codes.has(code), true);
  }
  assert.equal(codes.size, 200);
});

test("QA student phones are unique and in the supported local format", () => {
  const used = new Set();
  for (let i = 0; i < 100; i += 1) {
    const phone = samplePhone(used);
    assert.match(phone, /^\+9665(?:0|3|4|5|6|7|8|9)\d{7}$/u);
  }
  assert.equal(used.size, 100);
});

test("every generated question has exactly one matching answer option", () => {
  for (let i = 0; i < 200; i += 1) {
    const q = buildQuestion(i, 5);
    const expression = q.prompt.match(/(\d+)\s*([×+])\s*(\d+)$/u);
    assert.ok(expression, `unreadable sample question: ${q.prompt}`);
    const expected = expression[2] === "×"
      ? Number(expression[1]) * Number(expression[3])
      : Number(expression[1]) + Number(expression[3]);
    const choices = [q.optionA, q.optionB, q.optionC, q.optionD];
    assert.equal(Number(choices[q.correctOption]), expected);
    assert.equal(choices.filter((value) => Number(value) === expected).length, 1);
  }
});


test("Tahsili-only course codes remain canonical", () => {
  const used = new Set();
  for (let i = 0; i < 3; i++) assert.match(courseShortCode(used, { tahsiliOnly: true }), /^A[EN]\d{4}$/u);
});

test("video references must match Ghasham YouTube ID storage type", () => {
  assert.deepEqual(videoIds("jNQXAC9IVRw,aqz-KE-bpKQ"), ["jNQXAC9IVRw", "aqz-KE-bpKQ"]);
  assert.throws(() => videoIds("https://www.youtube.com/watch?v=jNQXAC9IVRw"));
});

test("generated question figures are genuine deflate-compressed PNGs", () => {
  const image = diagramPng(31, 65);
  assert.equal(image.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  const width = image.readUInt32BE(16), height = image.readUInt32BE(20);
  assert.deepEqual([width, height], [180, 92]);
  const compressedOffset = 41; // 8-byte header, 25-byte IHDR chunk, 8-byte IDAT prefix
  const compressedLength = image.readUInt32BE(33);
  assert.equal(inflateSync(image.subarray(compressedOffset, compressedOffset + compressedLength)).length, height * (1 + width * 3));
});


test("all four subjects produce a valid nonempty answer and four distinct choices", () => {
  for (const subject of ["math", "physics", "chemistry", "biology"]) {
    for (let n = 0; n < 20; n++) {
      const q = buildSubjectQuestion(subject, n, 3);
      assert.ok(q.prompt.includes("QA"));
      const options = [q.optionA, q.optionB, q.optionC, q.optionD];
      assert.equal(new Set(options).size, 4);
      assert.ok(options[q.correctOption]);
    }
  }
});
