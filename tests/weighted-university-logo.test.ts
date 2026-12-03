import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { detectWeightedUniversityLogoMime, WEIGHTED_UNIVERSITY_LOGO_MAX_BYTES } from "../lib/weighted-university-logo.ts";

test("university logo detector accepts PNG, JPEG, and WebP signatures", () => {
  assert.equal(detectWeightedUniversityLogoMime(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), "image/png");
  assert.equal(detectWeightedUniversityLogoMime(Uint8Array.from([0xff, 0xd8, 0xff, 0x00])), "image/jpeg");
  assert.equal(detectWeightedUniversityLogoMime(Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50])), "image/webp");
  assert.equal(detectWeightedUniversityLogoMime(new TextEncoder().encode("<svg></svg>")), null);
  assert.equal(WEIGHTED_UNIVERSITY_LOGO_MAX_BYTES, 500_000);
});

test("university names, ratios, and uploaded logos are managed from database-backed admin records", () => {
  const root = process.cwd();
  const schema = readFileSync(join(root, "prisma/schema.prisma"), "utf8");
  const migration = readFileSync(join(root, "prisma/migrations/20261203150000_weighted_university_logos/migration.sql"), "utf8");
  const adminAction = readFileSync(join(root, "actions/admin/weighted-universities.ts"), "utf8");
  const adminPage = readFileSync(join(root, "app/admin/(panel)/weighted-universities/page.tsx"), "utf8");
  assert.match(schema, /model WeightedUniversity \{[\s\S]*?logoData\s+Bytes\?\s+@db\.LongBlob[\s\S]*?model WeightedUniversityRule/);
  assert.match(migration, /ADD COLUMN `logoData` LONGBLOB NULL/);
  assert.match(migration, /ADD COLUMN `logoMimeType` VARCHAR\(50\) NULL/);
  assert.match(adminAction, /prisma\.weightedUniversity\.create/);
  assert.match(adminAction, /prisma\.weightedUniversityRule\.upsert/);
  assert.match(adminPage, /name="logoFile"/);
  assert.doesNotMatch(adminAction, /const (?:universities|seedUniversities)\s*=/);
});
