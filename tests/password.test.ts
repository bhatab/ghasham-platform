import assert from "node:assert/strict";
import test from "node:test";

import { isPasswordStrong, isPasswordWithinSupportedLength, passwordRuleState } from "../lib/password.ts";

test("password policy requires mixed case, number, and minimum length", () => {
  assert.equal(isPasswordStrong("Password1"), true);
  assert.equal(isPasswordStrong("password1"), false);
  assert.equal(isPasswordStrong("PASSWORD1"), false);
  assert.equal(isPasswordStrong("Password"), false);
  assert.equal(isPasswordStrong("Pass1"), false);
});

test("password policy rejects values beyond bcrypt's 72-byte boundary", () => {
  const longPassword = `${"A".repeat(70)}a1`;
  assert.equal(Buffer.byteLength(longPassword, "utf8"), 72);
  assert.equal(isPasswordWithinSupportedLength(longPassword), true);
  assert.equal(isPasswordStrong(longPassword), true);

  const tooLong = `${longPassword}x`;
  assert.equal(isPasswordWithinSupportedLength(tooLong), false);
  assert.equal(isPasswordStrong(tooLong), false);
});


test("client password rule state stays aligned with the server policy", () => {
  assert.deepEqual(passwordRuleState("Password1"), [true, true, true, true]);
  assert.deepEqual(passwordRuleState("password1"), [true, false, true, true]);
  assert.deepEqual(passwordRuleState("PASSWORD1"), [true, true, false, true]);
  assert.deepEqual(passwordRuleState("Password"), [true, true, true, false]);
});
