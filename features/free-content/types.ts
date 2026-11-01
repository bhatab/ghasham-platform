import type { TestPrepSubjectKey } from "@/features/test-prep/model/content-contract";

export type FreeTestLesson = {
  id: string;
  title: string;
  sectionTitle: string;
  questionCount: number;
};

export type FreeTestSubject = {
  key: TestPrepSubjectKey;
  curriculumId: string;
  lessons: FreeTestLesson[];
};

export type FreeTestSourceContent = {
  id: string;
  title: string;
  trainingEnabled: boolean;
  mockEnabled: boolean;
  subjects: FreeTestSubject[];
};

export type PublicFreeQuestion = {
  ref: string;
  questionId: string;
  prompt: string;
  options: string[];
  choiceTokens: string[];
  subject: TestPrepSubjectKey;
  lesson: { id: string; title: string; subject: TestPrepSubjectKey };
  imageUrl: string | null;
  hasExplanation: boolean;
};

export type FreeTestRevealMode = "immediate" | "after_completion";

export type FreeTestSession = {
  version: 1;
  sourceId: string;
  mode: "training" | "mock";
  title: string;
  revealMode: FreeTestRevealMode;
  durationSeconds: number | null;
  questions: PublicFreeQuestion[];
  createdAt: number;
};
