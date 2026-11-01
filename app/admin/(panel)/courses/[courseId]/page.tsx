import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { getPrivatePageMetadata } from "@/lib/seo";

export async function generateMetadata() {
  const t = await getTranslations("Admin");
  return getPrivatePageMetadata(t("curriculaTitle"));
}

export default async function AdminCoursePage({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  redirect(`/admin/courses/${courseId}/stats`);
}
