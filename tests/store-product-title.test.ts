import assert from "node:assert/strict";
import test from "node:test";
import { getStoreProductTitle } from "../lib/store-product-title.ts";

test("store names derive from the canonical course exam and year", () => {
  assert.equal(getStoreProductTitle("ae2026"), "ITAD 2026");
  assert.equal(getStoreProductTitle("ee2026"), "SAAT 2026");
});
