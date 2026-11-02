import { notFound } from "next/navigation";

import AdminCompetitionPage from "@/app/admin/(panel)/competition/page";

export { generateMetadata } from "@/app/admin/(panel)/competition/page";

export default async function CourseCompetitionPage({
  params,
  searchParams,
}: {
  params: Promise<{ courseId: string }>;
  searchParams: Promise<{ q?: string }>;
}) {
  const content = await AdminCompetitionPage({ params, searchParams });
  if (!content) notFound();
  return content;
}
