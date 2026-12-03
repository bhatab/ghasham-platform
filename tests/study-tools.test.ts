import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { pTable } from "periodic-table-data-complete";
import convert from "convert-units";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

test("periodic table uses packaged data for all elements and exposes useful properties", () => {
  const elements = JSON.parse(pTable) as Array<{ atomic_number: number; symbol: string; electron_configuration?: string }>;
  assert.equal(elements.length, 119, "source dataset includes undiscovered element 119 and the UI filters it");
  assert.ok(elements.some((element) => element.atomic_number === 8 && element.symbol === "O"));
  assert.ok(elements.some((element) => element.electron_configuration));
  const source = read("components/tools/PeriodicTable.tsx");
  assert.match(source, /electron_configuration/);
  assert.match(source, /atomic_number/);
  assert.match(read("app/(site)/tools/periodic-table/page.tsx"), /atomic_number <= 118/);
  assert.match(source, /blocks\.\$\{blockFor\(selected\)\}/);
  assert.doesNotMatch(source, /dataAttribution|allRightsReserved/);
  assert.match(source, /arabicNames/);
});

test("unit converter delegates conversions to convert-units", () => {
  assert.equal(convert(1000).from("m").to("km"), 1);
  assert.equal(convert(0).from("C").to("F"), 32);
  assert.match(read("lib/unit-converter.ts"), /convert\(value\)\.from\(from as never\)\.to\(to as never\)/);
  assert.match(read("lib/unit-converter.ts"), /volume: \["ml", "l", "m3", "ft3", "gal"\]/);
  assert.match(read("lib/unit-converter.ts"), /speed: \["m\/s", "km\/h", "knot", "ft\/s"\]/);
  assert.match(read("lib/unit-converter.ts"), /energy: \["J", "kJ", "Wh", "kWh", "MWh"\]/);
});

test("study tools are listed in both locales and focus statistics sync with the server", () => {
  for (const file of ["messages/ar.json", "messages/en.json"]) {
    const messages = JSON.parse(read(file));
    assert.ok(messages.Tools.periodicTable.title);
    assert.ok(messages.Tools.unitConverter.title);
    for (const category of ["volume", "speed", "energy"]) assert.ok(messages.Tools.unitConverter[category]);
    for (const unit of ["ml", "m3", "ft3", "gal", "m/s", "km/h", "knot", "ft/s", "J", "kJ", "Wh", "kWh", "MWh"]) assert.ok(messages.Tools.unitConverter.units[unit]);
  }
  assert.match(read("app/(site)/tools/page.tsx"), /periodic-table/);
  assert.doesNotMatch(read("app/(site)/tools/page.tsx"), /scientific-calculator/);
  assert.match(read("components/tools/StudyTimer.tsx"), /weeklyStats/);
  assert.match(read("components/tools/StudyTimer.tsx"), /\/api\/tools\/study-timer\/sessions/);
});
