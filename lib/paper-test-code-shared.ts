export const PAPER_TEST_CODE_SPACE = 1_000_000;

export function formatPaperTestCode(code: number) {
  if (
    !Number.isInteger(code) ||
    code < 0 ||
    code >= PAPER_TEST_CODE_SPACE
  ) {
    throw new Error("INVALID_PAPER_TEST_CODE");
  }

  return code.toString().padStart(6, "0");
}
