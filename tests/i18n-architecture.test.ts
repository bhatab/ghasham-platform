import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

function leafKeys(value: unknown, prefix = ""): string[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [prefix];
  return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) =>
    leafKeys(child, prefix ? `${prefix}.${key}` : key),
  );
}

function sourceFiles(root: string): string[] {
  return readdirSync(root).flatMap((name) => {
    const path = join(root, name);
    const stats = statSync(path);
    if (stats.isDirectory()) return sourceFiles(path);
    return /\.tsx?$/u.test(name) ? [path] : [];
  });
}

test("Arabic and English translation catalogs have identical leaf keys", () => {
  const ar = JSON.parse(readFileSync("messages/ar.json", "utf8")) as unknown;
  const en = JSON.parse(readFileSync("messages/en.json", "utf8")) as unknown;
  assert.deepEqual(leafKeys(ar).sort(), leafKeys(en).sort());
});

test("UI source does not reintroduce inline locale copy dictionaries", () => {
  const files = [...sourceFiles("app"), ...sourceFiles("components"), ...sourceFiles("features")]
    .filter((path) => !path.includes("app/generated/"));

  const offenders = files.filter((path) => {
    const source = readFileSync(path, "utf8");
    return /const\s+(?:copy|translations?|texts?)\s*=\s*(?:isArabic|locale)[\s\S]{0,80}\?/u.test(source);
  });

  assert.deepEqual(offenders, []);
});
