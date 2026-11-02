import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, chmodSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const script = new URL("../docker/bootstrap-fresh-db.sh", import.meta.url).pathname;

function simulate(state) {
  const root = mkdtempSync(join(tmpdir(), "ghasham-bootstrap-"));
  const app = join(root, "app");
  const bin = join(root, "bin");
  const log = join(root, "commands.log");
  try {
    mkdirSync(join(app, "prisma", "migrations", "20260806180000_add_book_admin_fields"), { recursive: true });
    mkdirSync(join(app, "prisma", "migrations", "20260815012000_add_book_download_tracking"), { recursive: true });
    mkdirSync(bin);
    writeFileSync(join(bin, "mariadb"), `#!/bin/bash
query="\${@: -1}"
if [[ "$query" == *"table_name <> '_prisma_migrations'"* ]]; then
  [[ "$FAKE_STATE" == existing ]] && echo 5 || echo 0
elif [[ "$query" == *"table_name = '_prisma_migrations'"* ]]; then
  [[ "$FAKE_STATE" == fresh ]] && echo 0 || echo 1
elif [[ "$query" == *"FROM ghasham._prisma_migrations"* ]]; then
  [[ "$FAKE_STATE" == bad-history ]] && echo '2 1' || echo '1 0'
else
  echo 'Unexpected SQL query' >&2
  exit 1
fi
`);
    writeFileSync(join(bin, "node"), '#!/bin/bash\nprintf "%s\\n" "$*" >> "$TEST_LOG"\n');
    chmodSync(join(bin, "mariadb"), 0o755);
    chmodSync(join(bin, "node"), 0o755);
    const result = spawnSync("bash", [script], {
      encoding: "utf8",
      env: {
        ...process.env,
        GHASHAM_APP_DIR: app,
        PATH: `${bin}:${process.env.PATH}`,
        TEST_LOG: log,
        FAKE_STATE: state,
      },
    });
    return { status: result.status, stderr: result.stderr, stdout: result.stdout,
      commands: (() => { try { return readFileSync(log, "utf8"); } catch { return ""; } })() };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test("fresh empty databases are baselined before future migrations", () => {
  const result = simulate("fresh");
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.commands, /db push/);
  assert.match(result.commands, /migrate resolve --applied 20260806180000_add_book_admin_fields/);
  assert.match(result.commands, /migrate resolve --applied 20260815012000_add_book_download_tracking/);
  assert.ok(result.commands.indexOf("db push") < result.commands.indexOf("migrate resolve"));
});

test("failed initial migration on an otherwise empty DB is recoverable", () => {
  const result = simulate("failed-first");
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.commands, /db push/);
});

test("existing databases are never pushed or baselined", () => {
  const result = simulate("existing");
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.commands, "");
});

test("unexpected migration history blocks automatic recovery", () => {
  const result = simulate("bad-history");
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /manual recovery required/);
  assert.equal(result.commands, "");
});

test("historical migration files do not include an initial CREATE TABLE migration", () => {
  const first = readFileSync(new URL("../prisma/migrations/20260806180000_add_book_admin_fields/migration.sql", import.meta.url), "utf8");
  assert.match(first, /^ALTER TABLE `books`/);
});
