import assert from "node:assert/strict";
import test from "node:test";

import { nextStarRatingValue } from "../components/ui/star-rating-keyboard.ts";

test("star rating arrows reach one and five without leaving the valid range", () => {
  assert.equal(nextStarRatingValue(1, "ArrowLeft", false), 1);
  assert.equal(nextStarRatingValue(1, "ArrowRight", false), 2);
  assert.equal(nextStarRatingValue(5, "ArrowRight", false), 5);
  assert.equal(nextStarRatingValue(3, "Home", false), 1);
  assert.equal(nextStarRatingValue(3, "End", false), 5);
  assert.equal(nextStarRatingValue(3, "Enter", false), null);
});

test("star rating horizontal arrows follow visual direction in RTL", () => {
  assert.equal(nextStarRatingValue(3, "ArrowLeft", true), 4);
  assert.equal(nextStarRatingValue(3, "ArrowRight", true), 2);
  assert.equal(nextStarRatingValue(5, "ArrowLeft", true), 5);
  assert.equal(nextStarRatingValue(1, "ArrowRight", true), 1);
});
