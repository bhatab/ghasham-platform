import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

function source(path: string) {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

test("routine access refresh no longer rotates refresh tokens", () => {
  const action = source("features/auth/actions/session-actions.ts");
  const session = source("features/auth/server/session.ts");
  assert.match(action, /refreshAccessSession\(session\.userId\)/);
  assert.doesNotMatch(action, /rotateRefreshSession/);
  assert.doesNotMatch(session, /rotateRefreshSession/);
});

test("successful background refresh does not refresh the full React tree", () => {
  const client = source("components/auth/SessionRefresh.tsx");
  assert.match(client, /result\.invalidated\) router\.refresh\(\)/);
  assert.doesNotMatch(client, /result\.refreshed[\s\S]{0,80}router\.refresh\(\)/);
});

test("server auth can bridge an expired access cookie with a valid opaque refresh session", () => {
  const auth = source("lib/auth.ts");
  const profileActions = source("features/auth/server/current-user.ts");
  const devices = source("lib/devices.ts");
  assert.match(auth, /hashRefreshToken\(refreshToken\)/);
  assert.match(auth, /session\.isRevoked \|\| session\.expiresAt <= new Date\(\)/);
  assert.match(auth, /async function mapUnbannedCurrentUser/);
  assert.match(auth, /if \(payload\?\.userId\)[\s\S]*?return mapUnbannedCurrentUser\(user\)/);
  assert.match(auth, /return mapUnbannedCurrentUser\(session\.user\)/);
  assert.match(auth, /const banned = await prisma\.bannedUsers\.findUnique/);
  assert.match(profileActions, /const user = await getCurrentUser\(\)/);
  assert.match(devices, /const user = await getCurrentUser\(\)/);
  assert.doesNotMatch(profileActions, /verifyToken/);
  assert.doesNotMatch(devices, /verifyToken/);
});
