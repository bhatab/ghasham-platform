import convert from "convert-units";

export const UNIT_CATEGORIES = {
  length: ["mm", "cm", "m", "km", "in", "ft"],
  mass: ["mg", "g", "kg", "lb"],
  time: ["s", "min", "h"],
  temperature: ["C", "F", "K"],
  volume: ["ml", "l", "m3", "ft3", "gal"],
  speed: ["m/s", "km/h", "knot", "ft/s"],
  energy: ["J", "kJ", "Wh", "kWh", "MWh"],
} as const;

export type UnitCategory = keyof typeof UNIT_CATEGORIES;
export type Unit = (typeof UNIT_CATEGORIES)[UnitCategory][number];

export function convertUnit(value: number, from: Unit, to: Unit) {
  return convert(value).from(from as never).to(to as never);
}
