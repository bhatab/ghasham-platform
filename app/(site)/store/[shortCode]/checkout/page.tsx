import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowRight, ArrowLeft } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";

import { CheckoutPanel } from "@/components/store/CheckoutPanel";
import prisma from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { resolveStorePrice } from "@/lib/store-pricing";
import { storeAccessNotice } from "@/lib/store-access-notice";
import { getStoreProductTitle } from "@/lib/store-product-title";
import { getCourseDisplayName, parseCourseShortCode } from "@/lib/course-code";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return {
    title: locale === "ar" ? "إتمام الطلب" : "Checkout",
    robots: { index: false, follow: false },
  };
}

export default async function StoreCheckoutPage({ params }: { params: Promise<{ shortCode: string }> }) {
  const [{ shortCode: rawCode }, locale, user, t, courseNameAr, courseNameEn] = await Promise.all([params, getLocale(), getCurrentUser(), getTranslations("StoreCheckout"), getTranslations({ locale: "ar", namespace: "MyContent" }), getTranslations({ locale: "en", namespace: "MyContent" })]);
  const shortCode = decodeURIComponent(rawCode).toUpperCase();
  const now = new Date();
  const product = await prisma.storeProduct.findFirst({
    where: { isPublished: true, OR: [{ unpublishAt: null }, { unpublishAt: { gt: now } }], course: { shortCode, isActive: true } },
    select: {
      courseId: true, titleAr: true, titleEn: true, priceHalalas: true, existingStudentPriceHalalas: true, compareAtHalalas: true,
      coverMimeType: true, id: true, updatedAt: true,
      accessEndMode: true, accessEndAt: true,
      audiencePrices: { select: { audienceCourseId: true, priceHalalas: true, compareAtHalalas: true } },
    },
  });
  const title = getStoreProductTitle(shortCode);
  if (!product || !title) notFound();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/store/${shortCode}/checkout`)}`);
  const displayName = getCourseDisplayName(shortCode, (key) => parseCourseShortCode(shortCode)?.language === "en" ? courseNameEn(key) : courseNameAr(key));
  const activeCourses = user ? await prisma.activatedCourses.findMany({ where: { userId: user.id, isActive: true }, select: { courseId: true } }) : [];
  const resolvedPrice = resolveStorePrice(product, activeCourses.map((course) => course.courseId));
  const currentPrice = resolvedPrice.priceHalalas;
  return <main className="min-h-[70vh] bg-background px-5 py-10 sm:py-14">
    <div className="mx-auto max-w-5xl">
      <Link href="/store" className="mb-6 inline-flex items-center gap-2 text-sm font-bold text-brand hover:underline">{locale === "ar" ? <ArrowRight className="size-4" /> : <ArrowLeft className="size-4" />}{t("back")}</Link>
      <header className="mb-7 text-center"><h1 className="text-2xl font-black sm:text-3xl">{t("title")}</h1></header>
      <CheckoutPanel
        locale={locale}
        shortCode={shortCode}
        title={displayName}
        cover={"/api/store/products/" + product.id + "/image?v=" + product.updatedAt.getTime()}
        priceHalalas={currentPrice}
        compareAtHalalas={resolvedPrice.compareAtHalalas}
        accessMessage={storeAccessNotice(product.accessEndMode, product.accessEndAt, locale)}
        isSignedIn={Boolean(user && !user.isAdmin && user.permissions === "0")}
      />
    </div>
  </main>;
}
