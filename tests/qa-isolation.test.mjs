import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const script = readFileSync("scripts/qa.sh", "utf8");
const compose = readFileSync("compose.yaml", "utf8");
const seed = readFileSync("scripts/qa/seed.mjs", "utf8");
const client = readFileSync("scripts/qa/client.mjs", "utf8");
const docker = readFileSync("Dockerfile", "utf8");
const ignore = readFileSync(".dockerignore", "utf8");

test("QA uses a separate project and port, with no production volume reset", () => {
  assert.match(script, /PROJECT=ghasham-qa/u);
  assert.match(script, /QA_PORT="\$\{GHASHAM_QA_HTTP_PORT:-3001\}"/u);
  assert.match(script, /QA database.*seed|seed\.mjs/u);
  assert.match(script, /read -r -p 'Type DELETE ghasham-qa to confirm/u);
  assert.match(script, /GHASHAM_QA_INSTANCE=isolated-qa/u);
  assert.match(compose, /GHASHAM_QA_INSTANCE/u);
  assert.match(compose, /GHASHAM_IMAGE:-ghasham-platform:local/u);
  assert.match(script, /GHASHAM_IMAGE=ghasham-platform:qa-runtime/u);
});

test("seeding refuses nonempty DB and only accepts explicitly QA-scoped credentials", () => {
  assert.match(seed, /await prisma\[delegateName\]\.count\(\)/u);
  assert.match(seed, /process\.stdin/u);
  assert.match(seed, /bcrypt\.hash\(password, 12\)/u);
  assert.match(seed, /isAdmin: true/u);
  assert.match(client, /process\.env\.GHASHAM_QA_INSTANCE !== "isolated-qa"/u);
  // docker compose exec does NOT inherit variables exported in the running
  // entrypoint process. Read the password from the private QA volume instead.
  assert.match(client, /readFileSync\("\/data\/secrets\/db-password"/u);
  assert.doesNotMatch(client, /password: process\.env\.DATABASE_PASSWORD/u);
});

test("Docker runtime bundles QA scripts and the disposable QA build includes test files", () => {
  assert.match(docker, /FROM builder AS qa/u);
  assert.match(docker, /COPY --from=builder \/app\/scripts\/qa/u);
  assert.doesNotMatch(ignore, /^tests$/mu);
});
