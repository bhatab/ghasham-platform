import assert from "node:assert/strict";
import test from "node:test";
import { storeCheckoutReturn } from "../lib/store-checkout-return.ts";

test("checkout return accepts only a valid internal course checkout path", () => {
  assert.equal(storeCheckoutReturn("/store/an2026/checkout"), "/store/AN2026/checkout");
  assert.equal(storeCheckoutReturn("/store/EE2026/checkout"), "/store/EE2026/checkout");
  for (const value of ["https://example.com", "//example.com", "/store/AN2026/samples", "/store/XX2026/checkout", "/store/AN2026/checkout/../admin", undefined]) {
    assert.equal(storeCheckoutReturn(value), null);
  }
});
