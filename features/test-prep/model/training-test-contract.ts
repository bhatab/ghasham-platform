/** Client/server-safe constants and serialized DTOs for training tests. */
export const TRAINING_TEST_MAX_QUESTIONS = 2000;
export const TRAINING_TEST_WINDOW_RADIUS = 5;

export type RevealMode = "immediate" | "after_completion";

export type TrainingSessionSnapshot = {
  id: string;
  title: string;
  status: "active" | "completed";
  revealMode: RevealMode;
  deliveryMode: "electronic" | "paper";
  generationMode: string;
  questionCount: number;
  currentPosition: number;
  startedAt: string;
  completedAt: string | null;
  elapsedSeconds: number;
  durationSeconds: number | null;
  expiresAt: string | null;
  scorePercent: number | null;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  flaggedCount: number;
  questionIds: string[];
  mockSection: null | {
    index: number;
    count: number;
    startPosition: number;
    endPosition: number;
    questionCount: number;
    minutes: number;
  };
  flags: Record<string, boolean>;
  answers: Record<
    string,
    {
      selectedDisplayIndex: number;
      clientAnsweredAt: string;
      isCorrect?: boolean;
      correctDisplayIndex?: number;
    }
  >;
};

export type TrainingQuestionPayload = {
  id: string;
  position: number;
  prompt: string;
  promptContent?: unknown;
  options: string[];
  optionsContent?: unknown[];
  imageUrl: string | null;
  hasExplanation: boolean;
  isFlagged: boolean;
  selectedDisplayIndex: number | null;
  feedback?: {
    isCorrect: boolean;
    correctDisplayIndex: number;
  };
};
