import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

function source(path: string) {
  return readFileSync(
    new URL(`../${path}`, import.meta.url),
    "utf8",
  );
}

test("server PDF preserves DOM ancestors while isolating the printable path", () => {
  const renderer = source(
    "lib/paper-pdf-renderer.ts",
  );

  assert.doesNotMatch(
    renderer,
    /document\.body\.replaceChildren/,
  );

  assert.match(
    renderer,
    /Array\.from\(parentElement\.children\)/,
  );
});

test("each physical sheet starts at page origin and stays inside one A4 page", () => {
  const renderer = source(
    "lib/paper-pdf-renderer.ts",
  );

  assert.match(
    renderer,
    /margin-top: 0 !important/,
  );

  assert.match(
    renderer,
    /height: 296\.5mm !important/,
  );

  assert.match(
    renderer,
    /overflow: hidden !important/,
  );

  assert.match(
    renderer,
    /break-inside: avoid-page !important/,
  );

  assert.match(
    renderer,
    /\.paper-sheet \+ \.paper-sheet[\s\S]*page-break-before: always !important/,
  );
});
