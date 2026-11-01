import assert from "node:assert/strict";
import test from "node:test";

import { PermissionSet, Permissions } from "../lib/permissions.ts";

test("persisted permission bit positions stay stable", () => {
  assert.equal(Permissions.USERS_VIEW, 0);
  assert.equal(Permissions.BOOKS_VIEW, 4);
  assert.equal(Permissions.ADMIN_DASHBOARD_VIEW, 12);
  assert.equal(Permissions.ADMINS_VIEW, 13);
  assert.equal(Permissions.COURSES_VIEW, 17);
  assert.equal(Permissions.FILES_DELETE, 21);
  assert.equal(Permissions.ENROLLMENTS_VIEW, 23);
  assert.equal(Permissions.BANS_EDIT, 28);
});

test("permission masks round-trip through the persisted hexadecimal format", () => {
  const original = PermissionSet.fromPermissions([
    Permissions.USERS_VIEW,
    Permissions.COURSES_EDIT,
    Permissions.BANS_EDIT,
  ]);
  const restored = PermissionSet.fromHex(original.toHex());

  assert.equal(restored.can("USERS_VIEW"), true);
  assert.equal(restored.can("COURSES_EDIT"), true);
  assert.equal(restored.can("BANS_EDIT"), true);
  assert.equal(restored.can("USERS_DELETE"), false);
});
