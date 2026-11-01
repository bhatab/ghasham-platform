import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("Prisma generate is not blocked by a missing DATABASE_URL", () => {
  const source = readFileSync("prisma.config.ts", "utf8");

  assert.doesNotMatch(source, /env\(["']DATABASE_URL["']\)/u);
  assert.match(source, /process\.env\.DATABASE_URL/u);
});

test("Prisma CLI supports Next.js local environment files", () => {
  const source = readFileSync("prisma.config.ts", "utf8");

  assert.match(source, /\.env\.local/u);
  assert.match(source, /\.env/u);
});
