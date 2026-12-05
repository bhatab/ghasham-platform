"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";

import { getCurrentUser } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { resolveStorePrice } from "@/lib/store-pricing";
import { getStoreProductTitle } from "@/lib/store-product-title";

export type FreeCheckoutResult = { ok: true; invoiceNumber: string } | { ok: false; error: string };

const POLICY_VERSION = "2026-08-15";

/** Free products are fulfilled atomically; client submitted prices are never accepted. */
export async function completeFreeStoreCheckout(shortCodeRaw: string, couponRaw: string, acceptedPolicy: boolean): Promise<FreeCheckoutResult> {
  const user = await getCurrentUser();
  if (!user || user.isAdmin || user.permissions !== "0") return { ok: false, error: "سجّل الدخول بحساب طالب لإتمام الطلب." };
  if (acceptedPolicy !== true) return { ok: false, error: "يجب الموافقة على سياسة الاستبدال والاسترجاع." };
  const shortCode = shortCodeRaw.trim().toUpperCase();
  if (!/^[A-Z0-9]{3,6}$/.test(shortCode)) return { ok: false, error: "تعذر العثور على المنتج." };
  const couponCode = couponRaw.trim().toUpperCase();
  if (couponCode && !/^[A-Z0-9_-]{3,64}$/.test(couponCode)) return { ok: false, error: "رمز الخصم غير صالح." };

  try {
    const order = await prisma.$transaction(async (tx) => {
      const product = await tx.storeProduct.findFirst({
        where: { isPublished: true, OR: [{ unpublishAt: null }, { unpublishAt: { gt: new Date() } }], course: { shortCode, isActive: true } },
        select: { id: true, courseId: true, titleAr: true, priceHalalas: true, compareAtHalalas: true, existingStudentPriceHalalas: true, audiencePrices: { select: { audienceCourseId: true, priceHalalas: true, compareAtHalalas: true } }, course: { select: { shortCode: true } } },
      });
      if (!product) throw new Error("PRODUCT_NOT_AVAILABLE");
      const productTitle = getStoreProductTitle(product.course.shortCode);
      if (!productTitle) throw new Error("PRODUCT_NOT_AVAILABLE");
      await tx.$queryRaw`SELECT id FROM store_products WHERE id = ${product.id} FOR UPDATE`;

      const alreadyOwns = await tx.activatedCourses.findUnique({ where: { userId_courseId: { userId: user.id, courseId: product.courseId } }, select: { isActive: true } });
      if (alreadyOwns?.isActive) throw new Error("ALREADY_OWNED");

      const activeCourses = await tx.activatedCourses.findMany({ where: { userId: user.id, isActive: true }, select: { courseId: true } });
      const basePrice = resolveStorePrice(product, activeCourses.map((course) => course.courseId)).priceHalalas;
      let discountHalalas = 0;
      let couponId: string | null = null;
      let appliedCode: string | null = null;
      const now = new Date();

      if (couponCode) {
        const coupon = await tx.storeCoupon.findUnique({ where: { code: couponCode }, include: { products: { select: { productId: true } } } });
        if (!coupon) throw new Error("COUPON_INVALID");
        await tx.$queryRaw`SELECT id FROM store_coupons WHERE id = ${coupon.id} FOR UPDATE`;
        const productAllowed = coupon.products.length ? coupon.products.some((item) => item.productId === product.id) : !coupon.productId || coupon.productId === product.id;
        if (!coupon.isActive || !productAllowed || (coupon.boundUserId && coupon.boundUserId !== user.id) || (coupon.startsAt && coupon.startsAt > now) || (coupon.expiresAt && coupon.expiresAt <= now)) throw new Error("COUPON_INVALID");
        const [redeemed, usedByUser] = await Promise.all([
          tx.storeCouponRedemption.count({ where: { couponId: coupon.id } }),
          tx.storeCouponRedemption.findUnique({ where: { couponId_userId: { couponId: coupon.id, userId: user.id } }, select: { id: true } }),
        ]);
        if ((coupon.maxUses !== null && redeemed >= coupon.maxUses) || usedByUser) throw new Error("COUPON_USED");
        discountHalalas = coupon.kind === "PERCENT" ? Math.floor(basePrice * coupon.value / 100) : Math.min(basePrice, coupon.value);
        couponId = coupon.id;
        appliedCode = coupon.code;
      }

      const totalHalalas = Math.max(0, basePrice - discountHalalas);
      if (totalHalalas !== 0) throw new Error("PAYMENT_UNAVAILABLE");

      const invoiceNumber = `GH-${new Date().toISOString().slice(0, 10).replaceAll("-", "")}-${randomBytes(4).toString("hex").toUpperCase()}`;
      const created = await tx.storeOrder.create({
        data: {
          invoiceNumber, userId: user.id, productId: product.id,
          productTitle, courseShortCode: product.course.shortCode,
          priceHalalas: basePrice, discountHalalas, totalHalalas,
          couponCode: appliedCode, status: "FREE", acceptedPolicyAt: now,
          policyVersion: POLICY_VERSION,
        },
        select: { id: true, invoiceNumber: true },
      });
      if (couponId) await tx.storeCouponRedemption.create({ data: { couponId, userId: user.id, orderId: created.id } });
      await tx.activatedCourses.upsert({
        where: { userId_courseId: { userId: user.id, courseId: product.courseId } },
        create: { userId: user.id, courseId: product.courseId, isActive: true },
        update: { isActive: true, activatedAt: new Date() },
      });
      return created;
    }, { isolationLevel: "Serializable", timeout: 15_000 });

    revalidatePath("/");
    revalidatePath("/my-orders");
    revalidatePath("/admin/store/orders");
    return { ok: true, invoiceNumber: order.invoiceNumber };
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    const messages: Record<string, string> = {
      PRODUCT_NOT_AVAILABLE: "المنتج غير متاح حالياً.",
      ALREADY_OWNED: "الدورة مفعّلة في حسابك مسبقاً.",
      COUPON_INVALID: "رمز الخصم غير صالح لهذا المنتج أو الحساب.",
      COUPON_USED: "انتهى عدد استخدامات هذا الرمز.",
      PAYMENT_UNAVAILABLE: "لا توجد وسيلة دفع متاحة لإتمام هذا الطلب بعد الخصم.",
    };
    return { ok: false, error: messages[code] ?? "تعذر إتمام الطلب الآن. حاول مجدداً." };
  }
}
