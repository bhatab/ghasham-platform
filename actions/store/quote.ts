"use server";

import { authRateLimit } from "@/lib/ratelimit";
import { getClientIp } from "@/lib/security/client-ip";
import { getCurrentUser } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { resolveStorePrice } from "@/lib/store-pricing";

export type StoreQuote =
  | { success: true; productId: string; priceHalalas: number; discountHalalas: number; totalHalalas: number }
  | { success: false; error: string };

export async function quoteStoreProduct(shortCodeRaw: string, couponRaw: string): Promise<StoreQuote> {
  const shortCode = shortCodeRaw.trim().toUpperCase();
  if (!/^[A-Z0-9]{3,6}$/.test(shortCode)) return { success: false, error: "تعذر العثور على المنتج." };
  const ip = await getClientIp();
  const limited = await authRateLimit.limit("store_coupon_" + ip);
  if (!limited.success) return { success: false, error: "تجاوزت عدد المحاولات. حاول لاحقاً." };
  const product = await prisma.storeProduct.findFirst({
    where: { isPublished: true, OR: [{ unpublishAt: null }, { unpublishAt: { gt: new Date() } }], course: { shortCode, isActive: true } },
    select: { id: true, courseId: true, priceHalalas: true, compareAtHalalas: true, existingStudentPriceHalalas: true, audiencePrices: { select: { audienceCourseId: true, priceHalalas: true, compareAtHalalas: true } } },
  });
  if (!product) return { success: false, error: "تعذر العثور على المنتج." };
  const user = await getCurrentUser();
  const activeCourses = user ? await prisma.activatedCourses.findMany({ where: { userId: user.id, isActive: true }, select: { courseId: true } }) : [];
  const basePrice = resolveStorePrice(product, activeCourses.map((course) => course.courseId)).priceHalalas;
  const code = couponRaw.trim().toUpperCase();
  if (!code) return { success: true, productId: product.id, priceHalalas: basePrice, discountHalalas: 0, totalHalalas: basePrice };
  if (!/^[A-Z0-9_-]{3,64}$/.test(code)) return { success: false, error: "رمز الخصم غير صالح أو غير متاح لهذا المنتج." };
  const coupon = await prisma.storeCoupon.findUnique({ where: { code }, include: { products: { select: { productId: true } } } });
  const now = new Date();
  const [redemptions, usedByUser] = coupon && user ? await Promise.all([
    prisma.storeCouponRedemption.count({ where: { couponId: coupon.id } }),
    prisma.storeCouponRedemption.findUnique({ where: { couponId_userId: { couponId: coupon.id, userId: user.id } }, select: { id: true } }),
  ]) : [0, null];
  const productAllowed = coupon ? (coupon.products.length ? coupon.products.some((item) => item.productId === product.id) : !coupon.productId || coupon.productId === product.id) : false;
  if (!coupon || !coupon.isActive || !productAllowed || (coupon.boundUserId && coupon.boundUserId !== user?.id) || (coupon.maxUses !== null && redemptions >= coupon.maxUses) || usedByUser || (coupon.startsAt && coupon.startsAt > now) || (coupon.expiresAt && coupon.expiresAt <= now)) {
    return { success: false, error: "رمز الخصم غير صالح أو غير متاح لهذا المنتج." };
  }
  const discountHalalas = coupon.kind === "PERCENT"
    ? Math.floor(basePrice * coupon.value / 100)
    : Math.min(basePrice, coupon.value);
  return { success: true, productId: product.id, priceHalalas: basePrice, discountHalalas, totalHalalas: Math.max(0, basePrice - discountHalalas) };
}
