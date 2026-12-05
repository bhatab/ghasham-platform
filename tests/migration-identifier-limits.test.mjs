import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

test("MariaDB migration index and constraint names fit the 64-character limit", () => {
  const root = new URL("../prisma/migrations/", import.meta.url).pathname;
  for (const migration of readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory())) {
    const sql = readFileSync(join(root, migration.name, "migration.sql"), "utf8");
    for (const match of sql.matchAll(/\b(?:UNIQUE\s+INDEX|INDEX|CONSTRAINT)\s+`([^`]+)`/gi)) {
      assert.ok(match[1].length <= 64, `${migration.name}: ${match[1]} has ${match[1].length} characters`);
    }
  }
});

test("PDF sample migration retains book titles up to the Books column width", () => {
  const sql = readFileSync(new URL("../prisma/migrations/20261205010000_independent_store_pdf_samples/migration.sql", import.meta.url), "utf8");
  assert.match(sql, /`title` VARCHAR\(191\) NOT NULL/);
  assert.match(sql, /COALESCE\(NULLIF\(s\.`title`,''\), b\.`title`\)/);
});
