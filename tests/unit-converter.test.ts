import test from "node:test";
import assert from "node:assert/strict";

import { convertUnit, UNIT_CATEGORIES } from "../lib/unit-converter.ts";

test("unit converter includes the requested volume, speed, and energy measures", () => {
  assert.deepEqual(UNIT_CATEGORIES.volume, ["ml", "l", "m3", "ft3", "gal"]);
  assert.deepEqual(UNIT_CATEGORIES.speed, ["m/s", "km/h", "knot", "ft/s"]);
  assert.deepEqual(UNIT_CATEGORIES.energy, ["J", "kJ", "Wh", "kWh", "MWh"]);
});

test("volume, speed, and energy conversions use the established conversion library", () => {
  assert.equal(convertUnit(1000, "ml", "l"), 1);
  assert.equal(convertUnit(36, "km/h", "m/s"), 10);
  assert.equal(convertUnit(1, "kWh", "kJ"), 3600);
});
