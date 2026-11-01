import { notFound } from "next/navigation";

import FreeTestRunScreen from "@/components/tests/free-content/FreeTestRunScreen";
import { getAiAssistantIdentity } from "@/lib/ai/provider";
import { getCurrentUser } from "@/lib/auth";
import { redirectPaidStudentFromFreeContent } from "@/lib/free-content-access";
import { getFreeTestSourceContent } from "@/lib/free-tests";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  return { title: "Free test", robots: { index: false, follow: false, noarchive: true } };
}

export default async function StandaloneFreeTestPage({ params }: { params: Promise<{ sourceId: string; mode: string }> }) {
  const { sourceId, mode } = await params;
  if (mode !== "training" && mode !== "mock") notFound();
  const [source, user] = await Promise.all([getFreeTestSourceContent(sourceId), getCurrentUser()]);
  if (!source || (mode === "training" && !source.trainingEnabled) || (mode === "mock" && !source.mockEnabled)) notFound();
  await redirectPaidStudentFromFreeContent(user, mode === "mock" ? "/tests/mock/new" : "/tests/training/new");
  return <FreeTestRunScreen sourceId={sourceId} mode={mode} authenticated={Boolean(user)} aiAssistantNames={getAiAssistantIdentity()} />;
}
