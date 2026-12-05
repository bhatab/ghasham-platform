import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";

import { Storefront, type StoreProductView } from "@/components/store/Storefront";
import prisma from "@/lib/prisma";
import { siteConfig } from "@/lib/site-config";
import { getCurrentUser } from "@/lib/auth";
import { resolveStorePrice } from "@/lib/store-pricing";
import { getStoreProductTitle } from "@/lib/store-product-title";
import { getCourseDisplayName, parseCourseShortCode } from "@/lib/course-code";
import { storeAccessNotice } from "@/lib/store-access-notice";
import { FEATURE_FLAG_CATALOG } from "@/lib/feature-flag-catalog";
import { deriveStoreCourseDetails } from "@/lib/store-course-details";
import arMessages from "@/messages/ar.json";
import enMessages from "@/messages/en.json";

export const metadata: Metadata = {
  title: { default: "المتجر التعليمي", template: "%s | منصة أ. غشام التعليمية" },
  description: "اختر دورتك التعليمية وتعرّف على الكتب والمحتوى المتاح داخل المنصة.",
};

export default async function StorePage() {
  const now = new Date();
  const [locale, socialT, products, user, media, enabledFlags, courseNameAr, courseNameEn] = await Promise.all([
    getLocale(),
    getTranslations("StoreSocial"),
    prisma.storeProduct.findMany({
      where: { isPublished: true, OR: [{ unpublishAt: null }, { unpublishAt: { gt: now } }], course: { isActive: true } },
      orderBy: [{ course: { shortCode: "desc" } }, { updatedAt: "desc" }],
      select: {
        id: true, courseId: true, titleAr: true, titleEn: true, subtitleAr: true, subtitleEn: true,
        priceHalalas: true, existingStudentPriceHalalas: true,
        compareAtHalalas: true, coverMimeType: true, accessEndMode: true, accessEndAt: true,
        audiencePrices: { select: { audienceCourseId: true, priceHalalas: true, compareAtHalalas: true } },
        updatedAt: true,
        features: { orderBy: { sortOrder: "asc" }, select: { labelAr: true, labelEn: true } },
        pdfSamples: { where: { isVisible: true }, orderBy: [{ subject: "asc" }, { sortOrder: "asc" }], select: { id: true, title: true, pageLimit: true, subject: true } },
        course: {
          select: {
            shortCode: true,
            books: { where: { isVisible: true, curriculumId: null }, orderBy: [{ subject: "asc" }, { sortOrder: "asc" }], select: { title: true, subject: true, filePath: true } },
            curricula: { where: { isVisible: true }, orderBy: [{ subject: "asc" }, { bookSortOrder: "asc" }], select: { name: true, subject: true, hasBooks: true, bookVisible: true, hasOnlineTests: true, book: { select: { title: true, filePath: true, isVisible: true } } } },
            instructors: { where: { isActive: true }, orderBy: [{ subject: "asc" }, { sortOrder: "asc" }], select: { name: true, phone: true, subject: true } },
          },
        },
      },
    }),
    getCurrentUser(),
    prisma.storeProductMedia.findMany({ where: { isVisible: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }], select: { id: true, kind: true, titleAr: true, titleEn: true, studentName: true, reviewTextAr: true, reviewTextEn: true, rating: true, examType: true, score: true, imageMimeType: true } }),
    prisma.featureFlag.findMany({ where: { status: "ON", key: { in: ["question-search", "weighted-grade", "study-timer", "unit-converter", "periodic-table", "ai-tools"] } }, select: { key: true } }),
    getTranslations({ locale: "ar", namespace: "MyContent" }),
    getTranslations({ locale: "en", namespace: "MyContent" }),
  ]);
  const english = locale !== "ar";
  const onTools = new Set(enabledFlags.map((flag) => flag.key));
  const activeCourseIds = user ? new Set((await prisma.activatedCourses.findMany({ where: { userId: user.id, isActive: true }, select: { courseId: true } })).map((entry) => entry.courseId)) : new Set<string>();
  const viewProducts: StoreProductView[] = products.filter((product) => getStoreProductTitle(product.course.shortCode) !== null).map((product) => {
    const contentLocale = parseCourseShortCode(product.course.shortCode)!.language;
    return {
      ...deriveStoreCourseDetails(product.course),
      ...resolveStorePrice(product, activeCourseIds),
      id: product.id,
      shortCode: product.course.shortCode,
      contentLocale,
      contentMessages: contentLocale === "en" ? enMessages.StoreProductDetails : arMessages.StoreProductDetails,
      title: getStoreProductTitle(product.course.shortCode)!,
      displayName: getCourseDisplayName(product.course.shortCode, (key) => contentLocale === "en" ? courseNameEn(key) : courseNameAr(key)),
      subtitle: contentLocale === "en" ? product.subtitleEn : product.subtitleAr,
      bookCount: deriveStoreCourseDetails(product.course).availableCount,
      accessMessage: storeAccessNotice(product.accessEndMode, product.accessEndAt, contentLocale),
      cover: "/api/store/products/" + product.id + "/image?v=" + product.updatedAt.getTime(),
      features: product.features.map((feature) => contentLocale === "en" ? feature.labelEn : feature.labelAr),
      samples: product.pdfSamples.map((sample) => ({ id: sample.id, title: sample.title, subject: sample.subject, pageLimit: sample.pageLimit, cover: null })),
      tools: FEATURE_FLAG_CATALOG.filter((feature) => onTools.has(feature.key)).map((feature) => feature.key),
    };
  });
  return <Storefront
    products={viewProducts}
    testimonials={media.filter((item) => item.kind === "TESTIMONIAL").map((item) => ({ kind: "review" as const, id: item.id, src: item.imageMimeType ? `/api/store/media/${item.id}` : null, alt: socialT("reviewImageAlt", { name: item.studentName || socialT("studentFallback") }), studentName: item.studentName || socialT("studentFallback"), quote: (english ? item.reviewTextEn || item.reviewTextAr : item.reviewTextAr) || "", rating: item.rating ?? 0 }))}
    scores={media.filter((item) => item.kind === "STUDENT_SCORE" && item.imageMimeType).map((item) => ({ kind: "score" as const, id: item.id, src: `/api/store/media/${item.id}`, alt: socialT("scoreImageAlt", { course: socialT(item.examType === "EARLY" ? "earlyCourse" : "standardCourse"), score: item.score ?? 0 }) }))}
    locale={locale}
    telegramUrl={siteConfig.social.telegram ?? null}
  />;
}
