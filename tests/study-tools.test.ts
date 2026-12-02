import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { create, all } from "mathjs";
import { pTable } from "periodic-table-data-complete";
import convert from "convert-units";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

test("scientific calculator uses Math.js for evaluated expressions and symbolic derivatives", () => {
  const math = create(all);
  assert.equal(math.evaluate("sin(pi / 6) + log(100, 10)"), 2.5);
  assert.equal(math.derivative("x^2 + 3x + 2", "x").toString(), "2 * x + 3");
  const source = read("components/tools/ScientificCalculator.tsx");
  assert.match(source, /math\.derivative/);
  assert.match(source, /function simpson/);
  assert.match(source, /allowedFunctions/);
});

test("periodic table uses packaged data for all elements and exposes useful properties", () => {
  const elements = JSON.parse(pTable) as Array<{ atomic_number: number; symbol: string; electron_configuration?: string }>;
  assert.equal(elements.length, 119, "source dataset includes undiscovered element 119 and the UI filters it");
  assert.ok(elements.some((element) => element.atomic_number === 8 && element.symbol === "O"));
  assert.ok(elements.some((element) => element.electron_configuration));
  const source = read("components/tools/PeriodicTable.tsx");
  assert.match(source, /electron_configuration/);
  assert.match(source, /atomic_number/);
  assert.match(read("app/(site)/tools/periodic-table/page.tsx"), /atomic_number <= 118/);
  assert.match(source, /isLanthanide \|\| isActinide/);
});

test("unit converter delegates conversions to convert-units", () => {
  assert.equal(convert(1000).from("m").to("km"), 1);
  assert.equal(convert(0).from("C").to("F"), 32);
  assert.match(read("components/tools/UnitConverter.tsx"), /convert\(number\)\.from\(from\)\.to\(to\)/);
});

test("study tools are listed in both locales and use local-only calculations", () => {
  for (const file of ["messages/ar.json", "messages/en.json"]) {
    const messages = JSON.parse(read(file));
    assert.ok(messages.Tools.scientificCalculator.title);
    assert.ok(messages.Tools.periodicTable.title);
    assert.ok(messages.Tools.unitConverter.title);
  }
  assert.match(read("app/(site)/tools/page.tsx"), /scientific-calculator/);
  assert.match(read("app/(site)/tools/page.tsx"), /periodic-table/);
});
