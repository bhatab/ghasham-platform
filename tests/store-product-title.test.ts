import assert from "node:assert/strict";
import test from "node:test";
import { getStoreProductTitle } from "../lib/store-product-title.ts";

test("store names follow the course language, session and year", () => {
  assert.equal(getStoreProductTitle("AN2026"), "اعتيادي 2026");
  assert.equal(getStoreProductTitle("AE2026"), "مبكر 2026");
  assert.equal(getStoreProductTitle("EN2026"), "SAAT 2026");
  assert.equal(getStoreProductTitle("EE2026"), "Early SAAT 2026");
  assert.equal(getStoreProductTitle("invalid"), null);
});
