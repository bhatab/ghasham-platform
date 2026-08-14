import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import MyEducationalContent from "@/components/courses/MyEducationalContent";
import { getCurrentUser } from "@/lib/auth";
import { getPageMetadata } from "@/lib/seo";
import { getSelectedCourse } from "@/lib/courses";
import { siteConfig } from "@/lib/site-config";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMetadata({ page: "myContent", path: "/my-content", index: false });
}

export default async function MyContentPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const t = await getTranslations("MyContent");
  const { courseOptions, selectedCourse } = await getSelectedCourse(user);
  const storeUrl = siteConfig.storeUrl;

  return (
    <main className="min-h-screen bg-background">
      <section className="container mx-auto max-w-3xl px-5 py-12 md:px-8">
        <div className="mb-8">
          <h1 className="text-3xl font-black text-foreground">{t("title")}</h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">{t("description")}</p>
        </div>
        <MyEducationalContent
          courses={courseOptions}
          selectedCourseId={selectedCourse?.id ?? null}
          storeUrl={storeUrl}
          labels={{
            activeContent: t("activeContent"),
            availableContent: t("availableContent"),
            selected: t("selected"),
            switch: t("switch"),
            buy: t("buy"),
            noCourses: t("noCourses"),
          }}
        />
      </section>
    </main>
  );
}
