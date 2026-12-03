import type { Metadata } from "next";
import { getLocale } from "next-intl/server";

import { Storefront, type StoreProductView } from "@/components/store/Storefront";
import prisma from "@/lib/prisma";

export const metadata: Metadata = {
  title: { default: "المتجر التعليمي", template: "%s | منصة أ. غشام التعليمية" },
  description: "اختر دورتك التعليمية وتعرّف على الكتب والمحتوى المتاح داخل المنصة.",
};

export default async function StorePage() {
  const [locale, products] = await Promise.all([
    getLocale(),
    prisma.storeProduct.findMany({
      where: { isPublished: true, course: { isActive: true } },
      orderBy: [{ course: { shortCode: "desc" } }, { updatedAt: "desc" }],
      select: {
        id: true, titleAr: true, titleEn: true, subtitleAr: true, subtitleEn: true,
        descriptionAr: true, descriptionEn: true, bookCount: true, priceHalalas: true,
        compareAtHalalas: true, coverMimeType: true,
        updatedAt: true,
        features: { orderBy: { sortOrder: "asc" }, select: { labelAr: true, labelEn: true } },
        media: { where: { isVisible: true }, orderBy: [{ kind: "asc" }, { sortOrder: "asc" }], select: { id: true, kind: true, titleAr: true, titleEn: true } },
        course: {
          select: {
            shortCode: true,
            books: { where: { isVisible: true }, orderBy: [{ subject: "asc" }, { sortOrder: "asc" }], select: { title: true, subject: true, curriculum: { select: { name: true } } } },
            instructors: { where: { isActive: true }, orderBy: [{ subject: "asc" }, { sortOrder: "asc" }], select: { name: true, subject: true } },
          },
        },
      },
    }),
  ]);
  const english = locale !== "ar";
  const viewProducts: StoreProductView[] = products.map((product) => ({
    id: product.id,
    shortCode: product.course.shortCode,
    title: english ? product.titleEn : product.titleAr,
    subtitle: english ? product.subtitleEn : product.subtitleAr,
    description: english ? product.descriptionEn : product.descriptionAr,
    bookCount: product.bookCount,
    priceHalalas: product.priceHalalas,
    compareAtHalalas: product.compareAtHalalas,
    cover: product.coverMimeType ? "/api/store/products/" + product.id + "/image?v=" + product.updatedAt.getTime() : null,
    features: product.features.map((feature) => english ? feature.labelEn : feature.labelAr),
    books: product.course.books.map((book) => ({ subject: book.subject, title: book.title, curriculum: book.curriculum?.name ?? null })),
    instructors: product.course.instructors.map((instructor) => ({ name: instructor.name, subject: instructor.subject })),
    testimonials: product.media.filter((item) => item.kind === "TESTIMONIAL").map((item) => ({ id: item.id, src: "/api/store/media/" + item.id, title: english ? item.titleEn ?? "" : item.titleAr ?? "" })),
    scores: product.media.filter((item) => item.kind === "STUDENT_SCORE").map((item) => ({ id: item.id, src: "/api/store/media/" + item.id, title: english ? item.titleEn ?? "" : item.titleAr ?? "" })),
  }));
  return <Storefront
    products={viewProducts}
    locale={locale}
    aboutLine={locale === "ar"
      ? "منصة تعليمية تجمع الكتب الرقمية والمحتوى لمساعدتك على الاستعداد للاختبارات."
      : "Digital books and learning content to help you prepare for your exams."}
  />;
}
