import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "منصة أ. غشام التعليمية",
    short_name: "أ. غشام",
    description: "منصة تعليمية متخصصة في الاستعداد لاختبار التحصيلي عبر ملفات التأسيس والتجميعات والاختبارات والشروحات والمصادر المنظمة.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#324ba0",
    lang: "ar",
    dir: "rtl",
    icons: [
      { src: "/brand/logo-icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/logo-icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
