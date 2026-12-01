import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";

const root = process.cwd();
const script = path.join(root, "docker/bootstrap-fresh-db.sh");

async function runBootstrap(overrides = {}) {
  const temp = await mkdtemp(path.join(os.tmpdir(), "ghasham-bootstrap-"));
  const app = path.join(temp, "app");
  const bin = path.join(temp, "bin");
  const log = path.join(temp, "prisma-calls.log");
  await mkdir(path.join(app, "prisma/migrations/20260101000000_first"), { recursive: true });
  await mkdir(path.join(app, "prisma/migrations/20260102000000_second"), { recursive: true });
  await mkdir(bin, { recursive: true });
  await writeFile(path.join(bin, "mariadb"), `#!/usr/bin/env bash
set -eu
query=""
for arg in "$@"; do case "$arg" in SELECT*) query="$arg";; esac; done
if [[ "$query" == *"table_name <> '_prisma_migrations'"* ]]; then printf '%s\\n' "\${NON_MIGRATION_TABLES:-0}"
elif [[ "$query" == *"table_name = '_prisma_migrations'"* ]]; then printf '%s\\n' "\${MIGRATION_TABLE_EXISTS:-0}"
elif [[ "$query" == *"COALESCE(SUM"* ]]; then printf '%s %s\\n' "\${MIGRATION_COUNT:-0}" "\${UNEXPECTED_MIGRATION_COUNT:-0}"
fi
`);
  await writeFile(path.join(bin, "node"), `#!/usr/bin/env bash
set -eu
printf '%s\\n' "$*" >> "$PRISMA_CALLS_LOG"
if [[ -n "\${FAIL_PRISMA_CALL:-}" && "$*" == *"$FAIL_PRISMA_CALL"* ]]; then exit 19; fi
`);
  await Promise.all([path.join(bin, "mariadb"), path.join(bin, "node")].map((file) => import("node:fs/promises").then(({ chmod }) => chmod(file, 0o755))));
  const result = spawnSync("bash", [script], {
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: `${bin}:${process.env.PATH}`,
      GHASHAM_APP_DIR: app,
      PRISMA_CALLS_LOG: log,
      ...overrides,
    },
  });
  const calls = await readFile(log, "utf8").catch(() => "");
  await rm(temp, { recursive: true, force: true });
  return { ...result, calls };
}

test("bootstrap skips populated databases without invoking schema push", async () => {
  const result = await runBootstrap({ NON_MIGRATION_TABLES: "4" });
  assert.equal(result.status, 0);
  assert.equal(result.calls, "");
});

test("bootstrap refuses unexpected migration history on an otherwise empty database", async () => {
  const result = await runBootstrap({ MIGRATION_TABLE_EXISTS: "1", MIGRATION_COUNT: "2", UNEXPECTED_MIGRATION_COUNT: "1" });
  assert.notEqual(result.status, 0);
  assert.equal(result.calls, "");
});

test("fresh bootstrap only pushes the empty schema and then baselines checked migrations", async () => {
  const result = await runBootstrap();
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.calls, /db push/);
  assert.match(result.calls, /migrate resolve --applied 20260101000000_first/);
  assert.match(result.calls, /migrate resolve --applied 20260102000000_second/);
  assert.doesNotMatch(result.calls, /accept-data-loss/);
});

test("bootstrap stops immediately when schema creation fails", async () => {
  const result = await runBootstrap({ FAIL_PRISMA_CALL: "db push" });
  assert.notEqual(result.status, 0);
  assert.match(result.calls, /db push/);
  assert.doesNotMatch(result.calls, /migrate resolve/);
});
