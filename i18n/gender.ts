export type AddressingGender = "male" | "female";

/** Female is explicit; every missing, neutral, or unknown value uses masculine addressing. */
export function getAddressingGender(gender: string | null | undefined): AddressingGender {
  return gender === "female" ? "female" : "male";
}
