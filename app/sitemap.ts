import type { MetadataRoute } from "next";

import { getSiteUrl } from "@/lib/seo";

export default function sitemap(): MetadataRoute.Sitemap {
  const siteUrl = getSiteUrl();

  return [
    {
      url: siteUrl.toString(),
      changeFrequency: "weekly",
      priority: 1,
    },
    ...["/terms", "/privacy", "/cookie-policy"].map((path) => ({
      url: new URL(path, siteUrl).toString(),
      changeFrequency: "yearly" as const,
      priority: 0.2,
    })),
  ];
}
