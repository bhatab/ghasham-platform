import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import TrainingTestRunner from "@/components/tests/TrainingTestRunner";
import { getAiAssistantIdentity } from "@/lib/ai/provider";
import { getCurrentUser } from "@/lib/auth";
import { getPrivatePageMetadata } from "@/lib/seo";
import { getTrainingQuestionWindow, getTrainingSessionSnapshot } from "@/lib/training-tests";

export async function generateMetadata({ params }: { params: Promise<{ testId: string }> }) {
  const user = await getCurrentUser();
  const [{ testId }, t] = await Promise.all([params, getTranslations("TestPrep")]);
  const session = user ? await getTrainingSessionSnapshot(testId, user) : null;
  return getPrivatePageMetadata(session?.title ?? t("dashboard.title"));
}

export default async function TrainingTestRunPage({ params }: { params: Promise<{ testId: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { testId } = await params;
  const session = await getTrainingSessionSnapshot(testId, user);
  if (!session) notFound();
  if (session.deliveryMode === "paper" && session.status !== "completed") redirect(`/api/tests/paper/${testId}/pdf`);
  const start = Math.max(session.mockSection?.startPosition ?? 0, session.currentPosition - 5);
  const end = Math.min(session.mockSection?.endPosition ?? (session.questionCount - 1), session.currentPosition + 5);
  const initialQuestions = await getTrainingQuestionWindow({ testId, userId: user.id, start, end });
  if (!initialQuestions) notFound();

  return <TrainingTestRunner initialSession={session} initialQuestions={initialQuestions} aiAssistantNames={getAiAssistantIdentity()} />;
}
