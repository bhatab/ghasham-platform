import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("platform login country picker shows only a direction-isolated dial code in the shared menu", () => {
  const phoneField = source("components/auth/PhoneField.tsx");
  const selectMenu = source("components/ui/SelectMenu.tsx");
  assert.match(phoneField, /SelectMenu/);
  assert.match(phoneField, /label: dialCodes\[code\]/);
  assert.match(phoneField, /dir: "ltr"/);
  assert.doesNotMatch(phoneField, /countryNames|next\/image|flags\//);
  assert.match(selectMenu, /dir=\{selected\?\.dir\}/);
  assert.match(selectMenu, /DropdownMenuContent dir=\{rtl \? "rtl" : "ltr"\}/);
});

test("login no longer renders the phone activation description", () => {
  const page = source("app/(site)/login/page.tsx");
  const ar = JSON.parse(source("messages/ar.json")) as { Login: Record<string, string> };
  const en = JSON.parse(source("messages/en.json")) as { Login: Record<string, string> };
  assert.doesNotMatch(page, /t\("description"\)/);
  assert.equal(ar.Login.description, undefined);
  assert.equal(en.Login.description, undefined);
});
