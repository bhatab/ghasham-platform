import { getTranslations } from "next-intl/server";
import { getPrivatePageMetadata } from "@/lib/seo";
import OfflineUnavailableClient from "./OfflineUnavailableClient";

export async function generateMetadata() {
  const t = await getTranslations("Offline");
  return getPrivatePageMetadata(t("pageNeedInternetTitle"));
}

export default async function OfflineUnavailablePage({ searchParams }: { searchParams: Promise<{ target?: string | string[] }> }) {
  const { target } = await searchParams;
  return <OfflineUnavailableClient target={typeof target === "string" ? target : ""} />;
}
