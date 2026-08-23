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
    {
      url: new URL("/books", siteUrl).toString(),
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: new URL("/lessons", siteUrl).toString(),
      changeFrequency: "weekly",
      priority: 0.8,
    },
    ...["/terms", "/privacy", "/cookie-policy"].map((path) => ({
      url: new URL(path, siteUrl).toString(),
      changeFrequency: "yearly" as const,
      priority: 0.3,
    })),
  ];
}
