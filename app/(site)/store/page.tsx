import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";

import { Storefront, type StoreProductView } from "@/components/store/Storefront";
import prisma from "@/lib/prisma";
import { siteConfig } from "@/lib/site-config";
import { getCurrentUser } from "@/lib/auth";
import { resolveStorePrice } from "@/lib/store-pricing";
import { getStoreProductTitle } from "@/lib/store-product-title";
import { storeAccessNotice } from "@/lib/store-access-notice";

export const metadata: Metadata = {
  title: { default: "المتجر التعليمي", template: "%s | منصة أ. غشام التعليمية" },
  description: "اختر دورتك التعليمية وتعرّف على الكتب والمحتوى المتاح داخل المنصة.",
};

export default async function StorePage() {
  const now = new Date();
  const [locale, socialT, products, user, media] = await Promise.all([
    getLocale(),
    getTranslations("StoreSocial"),
    prisma.storeProduct.findMany({
      where: { isPublished: true, OR: [{ unpublishAt: null }, { unpublishAt: { gt: now } }], course: { isActive: true } },
      orderBy: [{ course: { shortCode: "desc" } }, { updatedAt: "desc" }],
      select: {
        id: true, courseId: true, titleAr: true, titleEn: true, subtitleAr: true, subtitleEn: true,
        descriptionAr: true, descriptionEn: true, priceHalalas: true, existingStudentPriceHalalas: true,
        compareAtHalalas: true, coverMimeType: true, accessEndMode: true, accessEndAt: true, accessCanBeExtended: true,
        audiencePrices: { select: { audienceCourseId: true, priceHalalas: true, compareAtHalalas: true } },
        updatedAt: true,
        features: { orderBy: { sortOrder: "asc" }, select: { labelAr: true, labelEn: true } },
        samples: { where: { previewData: { not: null } }, orderBy: { sortOrder: "asc" }, select: { id: true, title: true, pageLimit: true, coverMimeType: true, book: { select: { title: true, subject: true } } } },
        course: {
          select: {
            shortCode: true,
            books: { where: { isVisible: true }, orderBy: [{ subject: "asc" }, { sortOrder: "asc" }], select: { title: true, subject: true, filePath: true, curriculum: { select: { name: true } } } },
            instructors: { where: { isActive: true }, orderBy: [{ subject: "asc" }, { sortOrder: "asc" }], select: { name: true, subject: true } },
          },
        },
      },
    }),
    getCurrentUser(),
    prisma.storeProductMedia.findMany({ where: { isVisible: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }], select: { id: true, kind: true, titleAr: true, titleEn: true, studentName: true, reviewTextAr: true, reviewTextEn: true, rating: true, examType: true, score: true, imageMimeType: true } }),
  ]);
  const english = locale !== "ar";
  const activeCourseIds = user ? new Set((await prisma.activatedCourses.findMany({ where: { userId: user.id, isActive: true }, select: { courseId: true } })).map((entry) => entry.courseId)) : new Set<string>();
  const viewProducts: StoreProductView[] = products.map((product) => ({
    ...resolveStorePrice(product, activeCourseIds),
    id: product.id,
    shortCode: product.course.shortCode,
    title: getStoreProductTitle(product.course.shortCode),
    subtitle: english ? product.subtitleEn : product.subtitleAr,
    description: english ? product.descriptionEn : product.descriptionAr,
    bookCount: product.course.books.filter((book) => book.filePath).length,
    accessMessage: storeAccessNotice(product.accessEndMode, product.accessEndAt, product.accessCanBeExtended, locale),
    cover: product.coverMimeType ? "/api/store/products/" + product.id + "/image?v=" + product.updatedAt.getTime() : null,
    features: product.features.map((feature) => english ? feature.labelEn : feature.labelAr),
    books: product.course.books.map((book) => ({ subject: book.subject, title: book.title, curriculum: book.curriculum?.name ?? null })),
    samples: product.samples.map((sample) => ({ id: sample.id, title: sample.title || sample.book.title, subject: sample.book.subject, pageLimit: sample.pageLimit, cover: sample.coverMimeType ? `/api/store/samples/${sample.id}/cover` : null })),
    instructors: product.course.instructors.map((instructor) => ({ name: instructor.name, subject: instructor.subject })),

  }));
  return <Storefront
    products={viewProducts}
    testimonials={media.filter((item) => item.kind === "TESTIMONIAL").map((item) => ({ kind: "review" as const, id: item.id, src: item.imageMimeType ? `/api/store/media/${item.id}` : null, alt: socialT("reviewImageAlt", { name: item.studentName || socialT("studentFallback") }), studentName: item.studentName || socialT("studentFallback"), quote: (english ? item.reviewTextEn || item.reviewTextAr : item.reviewTextAr) || "", rating: item.rating ?? 0 }))}
    scores={media.filter((item) => item.kind === "STUDENT_SCORE" && item.imageMimeType).map((item) => ({ kind: "score" as const, id: item.id, src: `/api/store/media/${item.id}`, alt: socialT("scoreImageAlt", { course: socialT(item.examType === "EARLY" ? "earlyCourse" : "standardCourse"), score: item.score ?? 0 }) }))}
    locale={locale}
    telegramUrl={siteConfig.social.telegram ?? null}
  />;
}
