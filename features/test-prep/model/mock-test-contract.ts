import type { TestPrepSubjectKey } from "@/features/test-prep/model/content-contract";

/** Client/server-safe paper mock-test structure. */
export const MOCK_TEST_SECTION_COUNT = 5;
export const MOCK_TEST_SECTION_QUESTIONS = 22;
export const MOCK_TEST_QUESTION_COUNT = 110;
export const MOCK_TEST_SECTION_MINUTES = 25;
export const MOCK_TEST_SECTION_SECONDS = MOCK_TEST_SECTION_MINUTES * 60;
export const MOCK_TEST_DURATION_MINUTES = MOCK_TEST_SECTION_COUNT * MOCK_TEST_SECTION_MINUTES;
export const MOCK_TEST_DURATION_SECONDS = MOCK_TEST_DURATION_MINUTES * 60;

export const MOCK_TEST_SUBJECT_TOTALS: Record<TestPrepSubjectKey, number> = {
  math: 30,
  physics: 30,
  chemistry: 25,
  biology: 25,
};

export const MOCK_TEST_SUBJECT_PER_SECTION: Record<TestPrepSubjectKey, number> = {
  math: 6,
  physics: 6,
  chemistry: 5,
  biology: 5,
};

export const MOCK_TEST_SUBJECTS = ["math", "physics", "chemistry", "biology"] as const satisfies readonly TestPrepSubjectKey[];

export function getMockSectionIndex(position: number) {
  const safe = Math.max(0, Math.min(Math.trunc(position), MOCK_TEST_QUESTION_COUNT - 1));
  return Math.min(MOCK_TEST_SECTION_COUNT - 1, Math.floor(safe / MOCK_TEST_SECTION_QUESTIONS));
}

export function getMockSectionBounds(sectionIndex: number) {
  const index = Math.max(0, Math.min(Math.trunc(sectionIndex), MOCK_TEST_SECTION_COUNT - 1));
  const startPosition = index * MOCK_TEST_SECTION_QUESTIONS;
  const endPosition = Math.min(MOCK_TEST_QUESTION_COUNT - 1, startPosition + MOCK_TEST_SECTION_QUESTIONS - 1);
  return { index, startPosition, endPosition, questionCount: endPosition - startPosition + 1 };
}
