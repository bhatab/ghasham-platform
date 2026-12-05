import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { CompetitionExperience } from "@/components/competition/CompetitionExperience";
import { getCurrentUser } from "@/lib/auth";
import { getCompetitionProfile, getCourseLeaderboard } from "@/lib/xp";
import { getSelectedCourseForPage } from "@/lib/courses";

import { getPrivatePageMetadata } from "@/lib/seo";

export async function generateMetadata() {
  const t = await getTranslations("Competition");
  return getPrivatePageMetadata(t("title"));
}

export default async function CompetitionPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { selectedCourse } = await getSelectedCourseForPage(user);
  if (!selectedCourse) redirect("/my-content");
  const t = await getTranslations("Competition");
  const [profile, leaderboard] = await Promise.all([
    getCompetitionProfile(user.id, selectedCourse.id),
    getCourseLeaderboard(user.id, selectedCourse.id),
  ]);

  return (
    <main className="min-h-[calc(100vh-80px)] bg-background">
      <section className="container mx-auto max-w-7xl px-5 py-10 lg:px-8">
        <h1 className="mb-6 text-3xl font-black leading-tight text-foreground">
          {t("title")}
        </h1>
        <CompetitionExperience profile={profile} leaderboard={leaderboard} userId={user.id} />
      </section>
    </main>
  );
}
