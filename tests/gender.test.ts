import assert from "node:assert/strict";
import test from "node:test";

import { getAddressingGender } from "../i18n/gender.ts";

test("female addressing requires an explicit female value", () => {
  assert.equal(getAddressingGender("female"), "female");
});

test("male is the fallback for missing, neutral, and unknown gender values", () => {
  assert.equal(getAddressingGender("male"), "male");
  assert.equal(getAddressingGender(null), "male");
  assert.equal(getAddressingGender(undefined), "male");
  assert.equal(getAddressingGender("neutral"), "male");
  assert.equal(getAddressingGender("unexpected"), "male");
});
