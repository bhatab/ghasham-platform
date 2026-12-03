"use server";

import { authRateLimit } from "@/lib/ratelimit";
import { getClientIp } from "@/lib/security/client-ip";
import prisma from "@/lib/prisma";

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
    where: { isPublished: true, course: { shortCode, isActive: true } },
    select: { id: true, priceHalalas: true },
  });
  if (!product) return { success: false, error: "تعذر العثور على المنتج." };
  const code = couponRaw.trim().toUpperCase();
  if (!code) return { success: true, productId: product.id, priceHalalas: product.priceHalalas, discountHalalas: 0, totalHalalas: product.priceHalalas };
  if (!/^[A-Z0-9_-]{3,64}$/.test(code)) return { success: false, error: "رمز الخصم غير صالح أو غير متاح لهذا المنتج." };
  const coupon = await prisma.storeCoupon.findUnique({ where: { code } });
  const now = new Date();
  if (!coupon || !coupon.isActive || (coupon.productId && coupon.productId !== product.id) || (coupon.startsAt && coupon.startsAt > now) || (coupon.expiresAt && coupon.expiresAt <= now)) {
    return { success: false, error: "رمز الخصم غير صالح أو غير متاح لهذا المنتج." };
  }
  const discountHalalas = coupon.kind === "PERCENT"
    ? Math.floor(product.priceHalalas * coupon.value / 100)
    : Math.min(product.priceHalalas, coupon.value);
  return { success: true, productId: product.id, priceHalalas: product.priceHalalas, discountHalalas, totalHalalas: Math.max(0, product.priceHalalas - discountHalalas) };
}
