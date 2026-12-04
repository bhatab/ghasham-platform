import assert from "node:assert/strict";
import test from "node:test";
import { isAdminRouteActive } from "../lib/admin-navigation.ts";

const links = ["/admin", "/admin/store", "/admin/store/products", "/admin/store/coupons", "/admin/store/orders", "/admin/store/reviews", "/admin/store/scores", "/admin/settings", "/admin/settings/features"];

test("admin navigation activates only the most specific section", () => {
  for (const href of links) {
    assert.equal(isAdminRouteActive(href, href, links), true);
    for (const other of links.filter((item) => item !== href)) assert.equal(isAdminRouteActive(href, other, links), false);
  }
  assert.equal(isAdminRouteActive("/admin/store/products/example", "/admin/store/products", links), true);
  assert.equal(isAdminRouteActive("/admin/settings/features", "/admin/settings", links), false);
});
