import type { TestPrepContentGroup, TestPrepContentSubject, TestPrepSubjectKey } from "@/features/test-prep/model/content-contract";

export type TestBuilderMode = "training" | "mock" | "external" | "review_boxes";
export type TestDeliveryMode = "electronic" | "paper";

export type ExternalTestSource = {
  title: string;
  backHref?: string;
  subjects: TestPrepContentSubject[];
};

export type ReviewBoxTestSource = {
  title?: string;
  backHref?: string;
  boxes: Array<{
    id: string;
    name: string;
    questionCount: number;
    questionIds: string[];
  }>;
};

export type PreviousTrainingTest = {
  id: string;
  title: string;
  questionCount: number;
  status: "completed" | "active";
  date: string;
  subjects: TestPrepSubjectKey[];
  deliveryMode?: TestDeliveryMode;
};

export type TestBuilderProps =
  | {
      mode: "training";
      contents: TestPrepContentGroup[];
      previousTests?: PreviousTrainingTest[];
      externalSource?: never;
      reviewBoxesSource?: never;
    }
  | {
      mode: "mock";
      contents?: never;
      previousTests: PreviousTrainingTest[];
      defaultTitles: { paper: string; electronic: string };
      sourceConfigured: boolean;
      externalSource?: never;
      reviewBoxesSource?: never;
    }
  | {
      mode: "external";
      contents?: never;
      previousTests?: never;
      externalSource: ExternalTestSource;
      reviewBoxesSource?: never;
    }
  | {
      mode: "review_boxes";
      contents?: never;
      previousTests?: never;
      externalSource?: never;
      reviewBoxesSource: ReviewBoxTestSource;
    };
