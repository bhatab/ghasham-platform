import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("vendored browser runtimes are excluded from application linting", () => {
  const source = readFileSync("eslint.config.mjs", "utf8");
  assert.match(source, /public\/vendor\/\*\*/u);
});
