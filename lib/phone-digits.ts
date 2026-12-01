/** Convert Arabic-Indic and Eastern Arabic-Indic numerals to ASCII digits. */
export function normalizePhoneDigits(value: string, maxLength = 10): string {
  return Array.from(value, (character) => {
    const codePoint = character.codePointAt(0)!;
    if (codePoint >= 0x0660 && codePoint <= 0x0669) {
      return String(codePoint - 0x0660);
    }
    if (codePoint >= 0x06f0 && codePoint <= 0x06f9) {
      return String(codePoint - 0x06f0);
    }
    return character;
  }).join("").replace(/[^0-9]/g, "").slice(0, maxLength);
}
