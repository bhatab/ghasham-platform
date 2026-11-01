import assert from "node:assert/strict";
import test from "node:test";

import { createRefreshToken, hashRefreshToken } from "../lib/security/refresh-token.ts";

test("refresh tokens are random opaque values and storage uses a one-way hash", () => {
  const first = createRefreshToken();
  const second = createRefreshToken();

  assert.notEqual(first, second);
  assert.match(first, /^[A-Za-z0-9_-]{40,}$/);
  assert.equal(hashRefreshToken(first).length, 64);
  assert.notEqual(hashRefreshToken(first), first);
  assert.equal(hashRefreshToken(first), hashRefreshToken(first));
});
