import { notFound, redirect } from "next/navigation";

import { getCurrentUser } from "@/lib/auth";
import { redirectPaidStudentFromFreeContent } from "@/lib/free-content-access";
import { getFreeTestSourceContent } from "@/lib/free-tests";

export async function generateMetadata({ params }: { params: Promise<{ sourceId: string }> }) {
  const { sourceId } = await params;
  const source = await getFreeTestSourceContent(sourceId);
  return { title: source?.title ?? "Free tests", robots: { index: true, follow: true } };
}

export default async function FreeTestSourceRedirect({ params }: { params: Promise<{ sourceId: string }> }) {
  const { sourceId } = await params;
  const [source, user] = await Promise.all([getFreeTestSourceContent(sourceId), getCurrentUser()]);
  if (!source) notFound();
  if (source.trainingEnabled) {
    await redirectPaidStudentFromFreeContent(user, "/tests/training/new");
    redirect(`/free-content/tests/${source.id}/training`);
  }
  if (source.mockEnabled) {
    await redirectPaidStudentFromFreeContent(user, "/tests/mock/new");
    redirect(`/free-content/tests/${source.id}/mock`);
  }
  notFound();
}
