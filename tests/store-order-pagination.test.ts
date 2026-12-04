import assert from "node:assert/strict";
import test from "node:test";

import { getStoreOrderOrderBy, normalizeOrderListFilters, orderSorts } from "../features/admin/store/model/order-list.ts";
import { hasIssuedStoreInvoice } from "../lib/store-invoice.ts";

test("every order sort ends with a unique id tie breaker", () => {
  for (const sort of orderSorts) {
    const orderBy = getStoreOrderOrderBy(sort);
    assert.deepEqual(Object.keys(orderBy.at(-1) ?? {}), ["id"], sort);
    assert.equal(Object.values(orderBy.at(-1) ?? {})[0], sort === "oldest" ? "asc" : "desc", sort);
  }
});

test("order filters normalize untrusted query values before the first page and subsequent pages", () => {
  assert.deepEqual(normalizeOrderListFilters({ q: "  student  ", status: "PAID", sort: "product" }), { q: "student", status: "PAID", sort: "product" });
  assert.deepEqual(normalizeOrderListFilters({ q: ["a", "b"], status: "unknown", sort: "unknown" }), { q: "", status: "all", sort: "newest" });
  assert.equal(normalizeOrderListFilters({ q: "x".repeat(200) }).q.length, 100);
});

test("an invoice is available only for a fulfilled free order or a paid order with payment time", () => {
  assert.equal(hasIssuedStoreInvoice({ status: "FREE", paidAt: null }), true);
  assert.equal(hasIssuedStoreInvoice({ status: "PAID", paidAt: new Date() }), true);
  assert.equal(hasIssuedStoreInvoice({ status: "PAID", paidAt: null }), false);
  for (const status of ["PENDING_PAYMENT", "FAILED", "CANCELLED", "REFUNDED"] as const) {
    assert.equal(hasIssuedStoreInvoice({ status, paidAt: null }), false, status);
  }
});
