import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import { formatNumber, getDateLocale, getNumberLocale, toLatinDigits } from "../i18n/format.ts";

const ROOT = process.cwd();
const NON_LATIN_DIGITS = /[٠-٩۰-۹]/;

test("Arabic UI keeps Arabic text while rendering Latin digits", () => {
  assert.match(getNumberLocale("ar"), /nu-latn/);
  assert.match(getDateLocale("ar"), /nu-latn/);
  const number = formatNumber(1234567, "ar");
  assert.equal(NON_LATIN_DIGITS.test(number), false);
  assert.match(number, /1.*2.*3.*4.*5.*6.*7/);
  const date = new Intl.DateTimeFormat(getDateLocale("ar"), { day: "numeric", month: "long", year: "numeric" })
    .format(new Date("2026-08-26T12:00:00Z"));
  assert.equal(NON_LATIN_DIGITS.test(date), false);
  assert.equal(toLatinDigits("١٢٣٤۵۶"), "123456");
});

test("Arabic translations do not ask ICU to localize digits", () => {
  const ar = fs.readFileSync(path.join(ROOT, "messages/ar.json"), "utf8");
  assert.doesNotMatch(ar, /\{[A-Za-z_][A-Za-z0-9_]*,\s*number\}/);
});

test("UI source never opts into Arabic-Indic numeral formatting", () => {
  const roots = ["app", "components", "features", "lib", "i18n"];
  const offenders: string[] = [];
  const walk = (dir: string) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === "generated") continue;
        walk(full);
      } else if (/\.(?:ts|tsx|js|jsx)$/.test(entry.name)) {
        if (full.endsWith(path.join("components", "auth", "OtpCodeInput.tsx"))) continue;
        const source = fs.readFileSync(full, "utf8");
        if (/nu-arab|numberingSystem\s*:\s*["']arab["']/.test(source)) offenders.push(path.relative(ROOT, full));
      }
    }
  };
  roots.forEach((root) => walk(path.join(ROOT, root)));
  assert.deepEqual(offenders, []);
});

test("detailed result API helper survives analytics refactors", () => {
  const source = fs.readFileSync(path.join(ROOT, "lib/student-analytics.ts"), "utf8");
  assert.match(source, /export async function getTrainingTestDetailedResult\s*\(/);
});
