export type LocalAnswer = {
  selectedDisplayIndex: number;
  clientAnsweredAt: string;
  feedback?: { isCorrect: boolean; correctDisplayIndex: number };
};

export type FinishResult = {
  title: string;
  questionCount: number;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  flaggedCount: number;
  scorePercent: number | null;
  elapsedSeconds: number;
};
