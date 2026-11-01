import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import MockTestsDashboard from "@/components/tests/MockTestsDashboard";
import { getCurrentUser } from "@/lib/auth";
import { getPrivatePageMetadata } from "@/lib/seo";

export async function generateMetadata() {
  const t = await getTranslations("TestPrep.ui.mockDashboard");
  return getPrivatePageMetadata(t("title"));
}

export default async function MockTestsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return <MockTestsDashboard />;
}
