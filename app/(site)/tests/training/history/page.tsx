import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import TrainingTestsHistory from "@/components/tests/TrainingTestsHistory";
import { getCurrentUser } from "@/lib/auth";
import { getPrivatePageMetadata } from "@/lib/seo";

export async function generateMetadata() {
  const t = await getTranslations("TestPrep.ui.history");
  return getPrivatePageMetadata(t("title"));
}

export default async function TrainingTestsHistoryPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return <TrainingTestsHistory />;
}
