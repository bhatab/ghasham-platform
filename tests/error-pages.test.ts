import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

test("error pages use the minimal branded error shell", () => {
  const shell = read("components/errors/ErrorShell.tsx");

  assert.match(shell, /\/brand\/logo\.svg/);
  assert.match(shell, /text-7xl/);
  assert.match(shell, /\{code\}/);
  assert.match(shell, /\{title\}/);
  assert.match(shell, /\{description\}/);
  assert.doesNotMatch(shell, /lucide-react/);
  assert.doesNotMatch(shell, /ErrorIllustration/);
  assert.doesNotMatch(shell, /blur-3xl|blur-xl/);
  assert.match(shell, /\{reference\}/);
});
