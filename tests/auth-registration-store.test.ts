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

test("store lists every published course inline and sends buy-now directly to checkout", () => {
  const page = source("app/(site)/store/page.tsx");
  const storefront = source("components/store/Storefront.tsx");
  assert.match(page, /storeProduct\.findMany/);
  assert.match(storefront, /products\.map\(\(product, index\) => <ProductCard/);
  assert.match(storefront, /href=\{`\/store\/\$\{encodeURIComponent\(product\.shortCode\)\}\/checkout`\}/);
  assert.match(storefront, /آراء طلابنا/);
  assert.match(storefront, /درجات طلابنا/);
});
