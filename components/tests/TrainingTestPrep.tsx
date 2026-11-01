import TestBuilder from "@/components/tests/TestBuilder";
import type { TestPrepContentGroup } from "@/features/test-prep/model/content-contract";

/**
 * Compatibility wrapper for the current training-test route.
 * New test experiences should use TestBuilder directly with mode="training",
 * mode="mock", or mode="external".
 */
export default function TrainingTestPrep({ contents }: { contents: TestPrepContentGroup[] }) {
  return <TestBuilder mode="training" contents={contents} />;
}
