import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const source = fs.readFileSync("components/ui/CornerConfetti.tsx", "utf8");
const pkg = JSON.parse(fs.readFileSync("package.json", "utf8")) as {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
};

test("result celebration uses canvas-confetti instead of handmade CSS particles", () => {
  assert.match(source, /from "canvas-confetti"/);
  assert.ok(pkg.dependencies?.["canvas-confetti"], "canvas-confetti dependency is missing");
  assert.doesNotMatch(source, /createPieces|ghasham-corner-confetti-burst|--confetti-x|--confetti-y/);
});

test("corner bursts are dense and travel inward at 45 degree diagonals", () => {
  assert.match(source, /fromLeft \? 45 : 135/);
  assert.match(source, /fireCornerBurst\("left", 125\)/);
  assert.match(source, /fireCornerBurst\("right", 125\)/);
  assert.match(source, /fireCornerBurst\("left", 70, true\)/);
  assert.match(source, /fireCornerBurst\("right", 70, true\)/);
  assert.match(source, /spread: softer \? 64 : 52/);
  assert.match(source, /disableForReducedMotion: true/);
});
