import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, ArrowLeft, LockKeyhole } from "lucide-react";
import { getLocale } from "next-intl/server";

import { CheckoutPanel } from "@/components/store/CheckoutPanel";
import prisma from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return {
    title: locale === "ar" ? "إتمام الطلب" : "Checkout",
    robots: { index: false, follow: false },
  };
}

export default async function StoreCheckoutPage({ params }: { params: Promise<{ shortCode: string }> }) {
  const [{ shortCode: rawCode }, locale, user] = await Promise.all([params, getLocale(), getCurrentUser()]);
  const shortCode = decodeURIComponent(rawCode).toUpperCase();
  const product = await prisma.storeProduct.findFirst({
    where: { isPublished: true, course: { shortCode, isActive: true } },
    select: {
      courseId: true, titleAr: true, titleEn: true, priceHalalas: true, existingStudentPriceHalalas: true, compareAtHalalas: true,
      coverMimeType: true, id: true, updatedAt: true,
    },
  });
  if (!product) notFound();
  const hasOtherCourse = user ? Boolean(await prisma.activatedCourses.findFirst({ where: { userId: user.id, isActive: true, courseId: { not: product.courseId } }, select: { id: true } })) : false;
  const currentPrice = hasOtherCourse && product.existingStudentPriceHalalas !== null ? product.existingStudentPriceHalalas : product.priceHalalas;
  const english = locale !== "ar";
  return <main className="min-h-[70vh] bg-background px-5 py-10 sm:py-14">
    <div className="mx-auto max-w-5xl">
      <Link href="/store" className="mb-6 inline-flex items-center gap-2 text-sm font-bold text-brand hover:underline">{locale === "ar" ? <ArrowRight className="size-4" /> : <ArrowLeft className="size-4" />}{english ? "Back to store" : "العودة إلى المتجر"}</Link>
      <header className="mb-7 text-center"><span className="mx-auto grid size-12 place-items-center rounded-2xl bg-brand/10 text-brand"><LockKeyhole className="size-5" /></span><h1 className="mt-3 text-2xl font-black sm:text-3xl">{english ? "Complete your order" : "إتمام الطلب"}</h1><p className="mt-2 text-sm text-muted-foreground">{english ? "Review the details before continuing." : "راجع تفاصيل المنتج قبل المتابعة."}</p></header>
      <CheckoutPanel
        locale={locale}
        shortCode={shortCode}
        title={english ? product.titleEn : product.titleAr}
        cover={product.coverMimeType ? "/api/store/products/" + product.id + "/image?v=" + product.updatedAt.getTime() : null}
        priceHalalas={currentPrice}
        compareAtHalalas={product.compareAtHalalas}
        isSignedIn={Boolean(user && !user.isAdmin && user.permissions === "0")}
      />
    </div>
  </main>;
}
