import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { isSessionUsable } from "../features/auth/server/session-state.ts";
import { shouldRefreshTreeAfterSessionAction } from "../features/auth/model/session-reconciliation.ts";
import { navigateAfterSessionChange, SESSION_CHANGE_KEY } from "../lib/browser/session-transition.ts";

function source(path: string) {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

test("durable session state accepts expired access-token fallback and rejects revoked or blocked sessions", () => {
  const now = new Date("2026-12-04T12:00:00Z");
  const valid = { isRevoked: false, expiresAt: new Date("2026-12-05T12:00:00Z"), user: { isActive: true, deletionScheduledFor: null } };
  assert.equal(isSessionUsable(valid, now), true);
  assert.equal(isSessionUsable(null, now), false);
  assert.equal(isSessionUsable({ ...valid, isRevoked: true }, now), false);
  assert.equal(isSessionUsable({ ...valid, expiresAt: now }, now), false);
  assert.equal(isSessionUsable({ ...valid, user: { ...valid.user, isActive: false } }, now), false);
  assert.equal(isSessionUsable({ ...valid, user: { ...valid.user, deletionScheduledFor: now } }, now), false);
});

test("auth navigation notifies other tabs and forces a fresh same-origin document", () => {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const changes: { key: string; value: string }[] = [];
  const destinations: string[] = [];
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { setItem: (key: string, value: string) => changes.push({ key, value }) } });
  Object.defineProperty(globalThis, "window", { configurable: true, value: { location: { origin: "https://example.test", replace: (value: string) => destinations.push(value) } } });
  try {
    navigateAfterSessionChange("/onboarding");
    navigateAfterSessionChange("//other.example");
    assert.deepEqual(destinations, ["https://example.test/onboarding", "https://example.test/"]);
    assert.equal(changes.length, 2);
    assert.ok(changes.every((change) => change.key === SESSION_CHANGE_KEY && change.value.length > 0));
  } finally {
    if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
    else Reflect.deleteProperty(globalThis, "window");
    if (originalStorage) Object.defineProperty(globalThis, "localStorage", originalStorage);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
});

test("background renewal only reconciles a guest tree or an invalidated session", () => {
  assert.equal(shouldRefreshTreeAfterSessionAction({ refreshed: true, invalidated: false }, false), true);
  assert.equal(shouldRefreshTreeAfterSessionAction({ refreshed: true, invalidated: false }, true), false);
  assert.equal(shouldRefreshTreeAfterSessionAction({ refreshed: false, invalidated: true }, true), true);
  assert.equal(shouldRefreshTreeAfterSessionAction({ refreshed: false, invalidated: false }, false), false);
});

test("routine access refresh does not rotate refresh tokens and checks the same durable state", () => {
  const action = source("features/auth/actions/session-actions.ts");
  const session = source("features/auth/server/session.ts");
  assert.match(action, /isSessionUsable\(session\)/);
  assert.match(action, /refreshAccessSession\(session\.userId\)/);
  assert.doesNotMatch(action, /rotateRefreshSession/);
  assert.doesNotMatch(session, /rotateRefreshSession/);
});

test("server auth checks the refresh session even when an access JWT exists", () => {
  const auth = source("lib/auth.ts");
  const profileActions = source("features/auth/server/current-user.ts");
  const devices = source("lib/devices.ts");
  assert.match(auth, /hashRefreshToken\(refreshToken\)/);
  assert.match(auth, /if \(!isSessionUsable\(session\)\) return null/);
  assert.match(auth, /return mapUnbannedCurrentUser\(session\.user\)/);
  assert.doesNotMatch(auth, /if \(payload\?\.userId\)/);
  assert.match(auth, /const banned = await prisma\.bannedUsers\.findUnique/);
  assert.match(profileActions, /const user = await getCurrentUser\(\)/);
  assert.match(devices, /const user = await getCurrentUser\(\)/);
});

test("auth transitions replace the document and background reconciliation updates stale tabs", () => {
  const login = source("components/auth/LoginForm.tsx");
  const signup = source("components/auth/SignupForm.tsx");
  const password = source("components/auth/RequiredPasswordChangeForm.tsx");
  const header = source("components/header.tsx");
  const loginLink = source("components/auth/LoginLink.tsx");
  const locked = source("components/LockedOverlay.tsx");
  const refresh = source("components/auth/SessionRefresh.tsx");
  const navigation = source("lib/browser/session-transition.ts");
  const loginPage = source("app/(site)/login/page.tsx");
  const home = source("app/(site)/page.tsx");
  const rootLayout = source("app/layout.tsx");
  const admin = source("components/admin/AdminSidebar.tsx");
  for (const component of [login, signup, password, header, admin]) assert.match(component, /navigateAfterSessionChange/);
  assert.doesNotMatch(login, /router\.replace|router\.refresh/);
  assert.match(navigation, /window\.location\.replace/);
  assert.match(refresh, /if \(result\.invalidated\) announceSessionChange\(\)/);
  assert.match(refresh, /if \(shouldRefreshTreeAfterSessionAction\(result, serverAuthenticated\)\) router\.refresh\(\)/);
  assert.match(refresh, /addEventListener\("storage", onStorage\)/);
  assert.match(refresh, /addEventListener\("visibilitychange", onResume\)/);
  assert.match(header, /<LoginLink/);
  assert.match(signup, /<LoginLink/);
  assert.match(locked, /<LoginLink/);
  assert.match(loginLink, /href="\/login"[\s\S]*?prefetch=\{false\}/);
  assert.match(loginLink, /window\.location\.assign/);
  assert.match(loginPage, /if \(await getCurrentUser\(\)\) redirect\(returnTo \?\? "\/"\)/);
  assert.match(home, /if \(!user\) return <StorePage \/>/);
  assert.match(rootLayout, /serverAuthenticated=\{Boolean\(user\)\}/);
});
