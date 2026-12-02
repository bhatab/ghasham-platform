import { NotificationCenter } from "@/components/notifications/NotificationCenter";
import { getCurrentUser } from "@/lib/auth";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

export async function generateMetadata() {
  const t = await getTranslations("Notifications");
  return { title: t("title") };
}

export default async function NotificationsPage() {
  if (!(await getCurrentUser())) redirect("/login");
  return <NotificationCenter />;
}
