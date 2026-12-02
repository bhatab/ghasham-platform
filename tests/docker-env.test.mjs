import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");

const publicVariables = [
  "NEXT_PUBLIC_SITE_URL", "NEXT_PUBLIC_STORE_URL", "NEXT_PUBLIC_SUPPORT_EMAIL",
  "NEXT_PUBLIC_TELEGRAM_URL", "NEXT_PUBLIC_WHATSAPP_URL", "NEXT_PUBLIC_X_URL",
  "NEXT_PUBLIC_SNAPCHAT_URL", "NEXT_PUBLIC_TWITTER_URL",
];

test("public configuration is present at both build and runtime", () => {
  const compose = read("compose.yaml");
  const dockerfile = read("Dockerfile");
  // .env.docker.example is intentionally gitignored because local deployments
  // may customize it; CI validates the tracked, secret-free template instead.
  const example = read(".env.example");
  for (const name of publicVariables) {
    const composeEntry = `${name}: \${${name}:-}`;
    assert.equal(compose.split(composeEntry).length - 1, 2, `${name} must be passed at build and runtime`);
    assert.match(dockerfile, new RegExp(`ARG ${name}=`));
    assert.ok(dockerfile.includes(`${name}=\${${name}}`), `${name} must be set during Next build`);
    assert.match(example, new RegExp(`^${name}=`, "m"));
  }
});

test("server secrets never become Docker build arguments or public variables", () => {
  const compose = read("compose.yaml");
  const dockerfile = read("Dockerfile");
  for (const secret of ["AUTHENTICA_API_KEY", "JWT_SECRET", "ENCRYPTION_KEY", "CRON_SECRET", "WEBHOOK_SECRET"]) {
    assert.doesNotMatch(dockerfile, new RegExp(`ARG ${secret}(?:=|\\n)`));
    assert.doesNotMatch(compose.slice(0, compose.indexOf("    environment:")), new RegExp(`${secret}:`));
  }
  assert.match(compose, /WEBHOOK_SECRET_SALLA: \${WEBHOOK_SECRET_SALLA:-\${WEBHOOK_SECRET:-}}/);
});

test("one-container DB and Redis connections stay entrypoint-owned", () => {
  const entrypoint = read("docker/entrypoint.sh");
  const compose = read("compose.yaml");
  for (const key of ["DATABASE_HOST", "DATABASE_PORT", "DATABASE_USER", "DATABASE_PASSWORD", "DATABASE_NAME", "DATABASE_URL", "REDIS_URL"]) {
    assert.doesNotMatch(compose, new RegExp(`^      ${key}:`, "m"));
    assert.ok(entrypoint.includes(key), `${key} must be provisioned by the entrypoint`);
  }
});
