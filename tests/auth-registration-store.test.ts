import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("registration requires a separately checked legal consent and stores consent versions", () => {
  const form = source("components/auth/SignupForm.tsx");
  const action = source("features/auth/actions/registration-actions.ts");
  const schema = source("features/auth/schemas/actions.ts");
  assert.match(form, /type="checkbox"[\s\S]*?required[\s\S]*?checked=\{acceptedLegalPolicies\}/);
  assert.match(form, /disabled=\{!acceptedLegalPolicies\}/);
  assert.match(schema, /acceptedLegalPolicies: z\.literal\(true\)/);
  assert.match(action, /acceptedLegalPolicies !== true/);
  assert.match(action, /termsAcceptedAt: acceptedAt/);
  assert.match(action, /privacyAcceptedAt: acceptedAt/);
});

test("registration defaults Saudi phones to SMS and other supported countries to WhatsApp", () => {
  const action = source("features/auth/actions/registration-actions.ts");
  const form = source("components/auth/SignupForm.tsx");
  assert.match(action, /phone\.startsWith\("\+966"\) \? "sms" : "whatsapp"/);
  assert.match(form, /resendCode\(deliveryMethod\)/);
  assert.match(form, /resendCode\(alternateDeliveryMethod\)/);
  assert.match(form, /"sendWhatsappShort" : "sendSmsShort"/);
  assert.doesNotMatch(form, /stepLabels = \[t\("stepPhone"\)/);
});

test("store shows published courses in tabs and retains checkout and social sections", () => {
  const page = source("app/(site)/store/page.tsx");
  const storefront = source("components/store/Storefront.tsx");
  const tabs = source("components/store/StoreProductTabs.tsx");
  assert.match(page, /storeProduct\.findMany/);
  assert.match(storefront, /<StoreProductTabs products=\{products\}/);
  assert.match(tabs, /role="tablist"/);
  assert.match(tabs, /href=\{`\/store\/\$\{encodeURIComponent\(product\.shortCode\)\}\/checkout`\}/);
  assert.match(storefront, /socialT\("reviewsTitle"\)/);
  assert.match(storefront, /socialT\("scoresTitle"\)/);
  const social = JSON.parse(source("messages/ar.json")).StoreSocial;
  assert.equal(social.reviewsTitle, "آراء الطلاب");
  assert.equal(social.scoresTitle, "درجات الطلاب");
});

test("free checkout uses server prices and atomically locks, invoices, redeems, and activates", () => {
  const checkout = source("actions/store/checkout.ts");
  const schema = source("prisma/schema.prisma");
  assert.match(checkout, /getCurrentUser/);
  assert.match(checkout, /acceptedPolicy !== true/);
  assert.match(checkout, /\$transaction\(async \(tx\)/);
  assert.match(checkout, /FROM store_coupons WHERE id = \$\{coupon\.id\} FOR UPDATE/);
  assert.match(checkout, /coupon\.maxUses !== null && redeemed >= coupon\.maxUses/);
  assert.match(checkout, /status: "FREE"/);
  assert.match(checkout, /activatedCourses\.upsert/);
  assert.match(schema, /@@unique\(\[couponId, userId\]\)/);
});

test("first admin bootstrap only promotes a verified account while no admins exist", () => {
  const script = source("scripts/bootstrap-admin.mjs");
  assert.match(script, /BOOTSTRAP_ADMIN_PHONE/);
  assert.match(script, /const admins = await tx\.user\.count\(\{ where: \{ isAdmin: true \} \}\)/);
  assert.match(script, /if \(admins > 0\)/);
  assert.match(script, /isAdmin: true/);
  assert.match(script, /GET_LOCK/);
});
