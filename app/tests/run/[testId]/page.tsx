import { notFound, redirect } from "next/navigation";

import TrainingTestRunner from "@/components/tests/TrainingTestRunner";
import { getCurrentUser } from "@/lib/auth";
import { getTrainingQuestionWindow, getTrainingSessionSnapshot } from "@/lib/training-tests";

export default async function TrainingTestRunPage({ params }: { params: Promise<{ testId: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { testId } = await params;
  const session = await getTrainingSessionSnapshot(testId, user);
  if (!session) notFound();
  if (session.deliveryMode === "paper" && session.status !== "completed") redirect(`/tests/print/${testId}?download=1`);
  const start = Math.max(0, session.currentPosition - 5);
  const end = Math.min(session.questionCount - 1, session.currentPosition + 5);
  const initialQuestions = await getTrainingQuestionWindow({ testId, userId: user.id, start, end });
  if (!initialQuestions) notFound();

  return <TrainingTestRunner initialSession={session} initialQuestions={initialQuestions} />;
}
