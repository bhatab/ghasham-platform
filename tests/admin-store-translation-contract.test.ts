import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { isAdminRouteActive } from "../lib/admin-navigation.ts";

type Catalog = Record<string, Record<string, string>>;
const ar = JSON.parse(readFileSync("messages/ar.json", "utf8")) as Catalog;
const en = JSON.parse(readFileSync("messages/en.json", "utf8")) as Catalog;
const namespaces = ["AdminStoreOverview", "AdminStoreProducts", "AdminStoreProductEditor", "AdminStore", "AdminCoupons", "AdminStoreOrders", "AdminStoreMedia"];
const read = (path: string) => readFileSync(path, "utf8");
const variables = (value: string) => [...value.matchAll(/\{([A-Za-z][A-Za-z0-9_]*)\b/gu)].map((match) => match[1]).sort();
const lookup = (catalog: typeof ar, namespace: string, key: string) => key.split(".").reduce<unknown>((value, part) => value && typeof value === "object" ? (value as Record<string, unknown>)[part] : undefined, catalog[namespace]);

test("product-cover messages have matching keys and variables", () => {
  const flatten = (value: Record<string, unknown>, prefix = ""): Record<string, string> => Object.fromEntries(Object.entries(value).flatMap(([key, entry]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return typeof entry === "string" ? [[path, entry]] : Object.entries(flatten(entry as Record<string, unknown>, path));
  }));
  const arabic = flatten(ar.AdminStoreCovers as unknown as Record<string, unknown>);
  const english = flatten(en.AdminStoreCovers as unknown as Record<string, unknown>);
  assert.deepEqual(Object.keys(arabic).sort(), Object.keys(english).sort());
  for (const key of Object.keys(arabic)) assert.deepEqual(variables(arabic[key]), variables(english[key]), key);
});

test("store catalog leaves and interpolation variables match across Arabic and English", () => {
  for (const namespace of namespaces) {
    assert.deepEqual(Object.keys(ar[namespace]).sort(), Object.keys(en[namespace]).sort(), namespace);
    for (const key of Object.keys(ar[namespace])) {
      assert.deepEqual(variables(ar[namespace][key]), variables(en[namespace][key]), `${namespace}.${key}`);
      assert.ok(ar[namespace][key].trim() && en[namespace][key].trim(), `${namespace}.${key}`);
      assert.doesNotMatch(ar[namespace][key], /^Admin(?:Store|Coupons|\.)/u, `${namespace}.${key}`);
      assert.doesNotMatch(en[namespace][key], /^Admin(?:Store|Coupons|\.)/u, `${namespace}.${key}`);
    }
  }
});

test("store page headings use the same names as their sidebar sections", () => {
  const headings = [
    ["storeOverview", "Admin", "storeOverview"],
    ["storeCoupons", "AdminCoupons", "title"],
    ["storeProducts", "AdminStoreProducts", "title"],
    ["storeOrders", "AdminStoreOrders", "title"],
    ["storeReviews", "AdminStoreMedia", "reviewsTitle"],
    ["storeScores", "AdminStoreMedia", "scoresTitle"],
  ] as const;
  for (const catalog of [ar, en]) {
    for (const [sidebarKey, namespace, headingKey] of headings) {
      assert.equal(catalog.Admin[sidebarKey], catalog[namespace][headingKey], sidebarKey);
    }
  }
  const sidebar = read("components/admin/AdminSidebar.tsx");
  for (const [path, key] of [
    ["/admin/store", "storeOverview"], ["/admin/store/coupons", "storeCoupons"],
    ["/admin/store/products", "storeProducts"], ["/admin/store/orders", "storeOrders"],
    ["/admin/store/reviews", "storeReviews"], ["/admin/store/scores", "storeScores"],
  ]) {
    assert.ok(sidebar.includes(`href: "${path}", label: t("${key}")`), `${path}: sidebar label`);
  }
  assert.match(read("app/admin/(panel)/store/page.tsx"), /PageHeader title=\{t\("storeOverview"\)\}/u);
  for (const path of ["products/page.tsx", "coupons/page.tsx", "orders/page.tsx"]) {
    assert.match(read(`app/admin/(panel)/store/${path}`), /PageHeader title=\{t\("title"\)\}/u, path);
  }
  assert.match(read("components/admin/StoreMediaAdminPage.tsx"), /PageHeader title=\{t\(review \? "reviewsTitle" : "scoresTitle"\)\}/u);
});

test("store UI literal translation calls resolve and nested products keep the correct active section", () => {
  const sources = [
    ["app/admin/(panel)/store/page.tsx", "AdminStoreOverview", "storeT"],
    ["app/admin/(panel)/store/products/page.tsx", "AdminStoreProducts", "t"],
    ["app/admin/(panel)/store/products/[courseId]/page.tsx", "AdminStoreProductEditor", "t"],
    ["app/admin/(panel)/store/products/[courseId]/samples/page.tsx", "AdminStoreSamples", "t"],
    ["components/admin/StorePdfSamplesManager.tsx", "AdminStoreSamples", "t"],
    ["app/admin/(panel)/store/products/[courseId]/covers/page.tsx", "AdminStoreCovers", "t"],
    ["components/admin/StoreCoverManager.tsx", "AdminStoreCovers", "t"],
    ["app/admin/(panel)/store/coupons/page.tsx", "AdminCoupons", "t"],
    ["app/admin/(panel)/store/orders/page.tsx", "AdminStoreOrders", "t"],
    ["components/admin/StoreOrdersList.tsx", "AdminStoreOrders", "t"],
    ["components/admin/StoreMediaAdminPage.tsx", "AdminStoreMedia", "t"],
    ["components/admin/StoreMediaForm.tsx", "AdminStoreMedia", "t"],
    ["components/admin/StoreProductForm.tsx", "AdminStoreProductEditor", "t"],
    ["components/admin/StoreFeatureEditor.tsx", "AdminStoreProductEditor", "t"],
    ["components/admin/StorePricingTiers.tsx", "AdminStore", "t"],
    ["components/admin/StoreAccessNoticeEditor.tsx", "AdminStore", "t"],
  ] as const;
  for (const [path, namespace, translator] of sources) {
    const source = read(path);
    assert.doesNotMatch(source, /\p{Script=Arabic}/u, path);
    const references = [...source.matchAll(new RegExp(`\\b${translator}\\("([^"]+)"`, "gu"))];
    assert.ok(references.length > 0, `${path}: no literal translation references were checked`);
    for (const match of references) {
      assert.ok(lookup(ar, namespace, match[1]) && lookup(en, namespace, match[1]), `${path}: ${namespace}.${match[1]}`);
    }
  }
  const editor = read("app/admin/(panel)/store/products/[courseId]/page.tsx");
  assert.match(editor, /const \[t, courseT, subjectT, locale, courses\] = await Promise\.all\(\[\s*getTranslations\("AdminStoreProductEditor"\),\s*getTranslations\("MyContent"\)/u);
  assert.match(editor, /<AdminBackButton href="\/admin\/store\/products"/u);
  for (const key of ["saved", "invalid", "forbidden", "failed", "blue", "purple", "green", "coverBrand", "coverCaption", "unknownSubject"]) {
    assert.ok(ar.AdminStoreProductEditor[key] && en.AdminStoreProductEditor[key], key);
  }
  for (const key of ["PENDING_PAYMENT", "PAID", "FREE", "FAILED", "CANCELLED", "REFUNDED"]) {
    assert.ok(ar.AdminStoreOrders[key] && en.AdminStoreOrders[key], key);
  }
  for (const key of ["reviewsTitle", "scoresTitle", "addReview", "addScore", "optionalImage", "requiredImage", "reviewImageHint", "scoreImageHint", "saveFailed", "invalidInput", "invalidImage", "missingImage", "invalidReview", "invalidRating", "invalidScore", "invalidSort", "early", "standard", "visible", "hidden", "hide", "show"]) {
    assert.ok(ar.AdminStoreMedia[key] && en.AdminStoreMedia[key], key);
  }
  const links = ["/admin/store", "/admin/store/coupons", "/admin/store/products", "/admin/store/orders", "/admin/store/reviews", "/admin/store/scores"];
  assert.equal(isAdminRouteActive("/admin/store/products/abc", "/admin/store/products", links), true);
  assert.equal(isAdminRouteActive("/admin/store/products/abc/samples", "/admin/store/products", links), true);
  assert.equal(isAdminRouteActive("/admin/store/products/abc/covers", "/admin/store/products", links), true);
  assert.equal(isAdminRouteActive("/admin/store/products/abc", "/admin/store", links), false);
});
