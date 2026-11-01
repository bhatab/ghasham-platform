import { notFound } from "next/navigation";
import FreeTestExperience from "@/components/tests/FreeTestExperience";
import { getCurrentUser } from "@/lib/auth";
import { redirectPaidStudentFromFreeContent } from "@/lib/free-content-access";
import { getFreeTestSourceContent } from "@/lib/free-tests";

export async function generateMetadata({ params }: { params: Promise<{ sourceId: string; mode: string }> }) {
  const { sourceId } = await params;
  const source = await getFreeTestSourceContent(sourceId);
  return { title: source?.title ?? "Free test", robots: { index: false, follow: false, noarchive: true } };
}

export default async function FreeTestRunPage({ params }: { params: Promise<{ sourceId: string; mode: string }> }) {
  const { sourceId, mode } = await params;
  if (mode !== "training" && mode !== "mock") notFound();
  const [source, user] = await Promise.all([getFreeTestSourceContent(sourceId), getCurrentUser()]);
  if (!source || (mode === "training" && !source.trainingEnabled) || (mode === "mock" && !source.mockEnabled)) notFound();
  await redirectPaidStudentFromFreeContent(user, mode === "mock" ? "/tests/mock/new" : "/tests/training/new");
  return (
    <FreeTestExperience
      source={source}
      mode={mode}
    />
  );
}
