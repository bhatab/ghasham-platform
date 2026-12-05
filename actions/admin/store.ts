"use server";

import { revalidatePath } from "next/cache";
import { PDFDocument } from "pdf-lib";

import { getAdminActor, getAdminCourseActor } from "@/lib/admin";
import { composeStoreCover, detectStoreImageMime, squareStoreImage, STORE_IMAGE_MAX_BYTES } from "@/lib/store-images";
import { getStoreProductTitle } from "@/lib/store-product-title";
import prisma from "@/lib/prisma";

const read = (data: FormData, key: string) => String(data.get(key) ?? "").trim();
const parsePrice = (value: string) => {
  if (!/^\d{1,7}(?:\.\d{1,2})?$/.test(value)) return null;
  const amount = Math.round(Number(value) * 100);
  return Number.isSafeInteger(amount) && amount >= 0 ? amount : null;
};

async function readImage(file: FormDataEntryValue | null) {
  if (!(file instanceof File) || file.size === 0) return null;
  if (file.size > STORE_IMAGE_MAX_BYTES) return false;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mimeType = detectStoreImageMime(bytes);
  if (!mimeType || (file.type && file.type !== mimeType)) return false;
  return { bytes, mimeType, name: file.name.slice(0, 255) };
}

export async function saveStoreProduct(formData: FormData) {
  const courseId = read(formData, "courseId");
  const actor = courseId ? await getAdminCourseActor(courseId, { permission: "COURSES_EDIT" }) : null;
  if (!actor) return { ok: false as const, error: "forbidden" as const };
  const course = courseId ? await prisma.availableCourses.findUnique({ where: { id: courseId }, select: { id: true, shortCode: true } }) : null;
  if (!course) return { ok: false as const, error: "invalid" as const };
  const titleAr = getStoreProductTitle(course.shortCode);
  if (!titleAr) return { ok: false as const, error: "invalidCode" as const };
  const titleEn = titleAr;
  const totalUploadBytes = [...formData.values()].reduce((sum, value) => sum + (value instanceof File ? value.size : 0), 0);
  if (totalUploadBytes > 20_000_000) return { ok: false as const, error: "invalid" as const };
  const price = parsePrice(read(formData, "price"));
  const compareAtRaw = read(formData, "compareAtPrice");
  const compareAt = compareAtRaw ? parsePrice(compareAtRaw) : null;
  const unpublishText = read(formData, "unpublishAt");
  const unpublishAt = unpublishText ? new Date(`${unpublishText}+03:00`) : null;
  const accessEndMode = read(formData, "accessEndMode") as "OPEN" | "DATE" | "NEXT_COURSE";
  const accessEndDateText = read(formData, "accessEndDate");
  const accessEndAt = accessEndDateText ? new Date(`${accessEndDateText}T23:59:59+03:00`) : null;
  const accessCanBeExtended = false;
  const tierCourseIds = formData.getAll("tierCourseId").map((value) => String(value).trim()).filter(Boolean);
  const tierPriceRaw = formData.getAll("tierPrice").map((value) => String(value).trim());
  const tierCompareRaw = formData.getAll("tierCompareAtPrice").map((value) => String(value).trim());
  if (tierCourseIds.length !== tierPriceRaw.length || tierCourseIds.length !== tierCompareRaw.length || new Set(tierCourseIds).size !== tierCourseIds.length) return { ok: false as const, error: "invalid" as const };
  const tiers = tierCourseIds.map((audienceCourseId, index) => {
    const tierPrice = parsePrice(tierPriceRaw[index]);
    const compareRaw = tierCompareRaw[index];
    const tierCompare = compareRaw ? parsePrice(compareRaw) : null;
    return { audienceCourseId, priceHalalas: tierPrice, compareAtHalalas: tierCompare, valid: tierPrice !== null && (!compareRaw || (tierCompare !== null && tierCompare > tierPrice)) };
  });


  if (titleAr.length > 180 || titleEn.length > 180 || price === null || (compareAtRaw && (compareAt === null || compareAt <= price)) || (unpublishAt && Number.isNaN(unpublishAt.getTime())) || !["OPEN", "DATE", "NEXT_COURSE"].includes(accessEndMode) || (accessEndMode === "DATE" && (!accessEndDateText || !accessEndAt || Number.isNaN(accessEndAt.getTime()))) || tiers.some((tier) => !tier.valid)) return { ok: false as const, error: "invalid" as const };
  if (tiers.length && (await prisma.availableCourses.count({ where: { id: { in: tierCourseIds, not: courseId } } })) !== tierCourseIds.length) return { ok: false as const, error: "invalid" as const };
  if (!actor.user.isAdmin && tiers.length && (await prisma.activatedCourses.count({ where: { userId: actor.user.id, isActive: true, courseId: { in: tierCourseIds } } })) !== tierCourseIds.length) return { ok: false as const, error: "invalid" as const };

  const featuresAr = formData.getAll("featuresAr").map((value) => String(value).trim()).filter(Boolean).slice(0, 20);
  const featuresEn = formData.getAll("featuresEn").map((value) => String(value).trim()).filter(Boolean).slice(0, 20);
  if (featuresAr.length !== featuresEn.length) return { ok: false as const, error: "invalid" as const };
  const sampleBookIds = [...new Set(formData.getAll("sampleBookIds").map(String).filter(Boolean))].slice(0, 80);
  const validSampleBooks = sampleBookIds.length ? await prisma.books.findMany({ where: { id: { in: sampleBookIds }, courseId, isVisible: true, filePath: { not: null } }, select: { id: true } }) : [];
  if (validSampleBooks.length !== sampleBookIds.length) return { ok: false as const, error: "invalid" as const };
  const sampleCovers = new Map<string, Exclude<Awaited<ReturnType<typeof readImage>>, null | false>>();
  const samplePreviews = new Map<string, { bytes: Uint8Array<ArrayBuffer>; name: string }>();
  const sampleLimits = new Map<string, number>();
  const sampleTitles = new Map<string, string>();
  for (const bookId of sampleBookIds) {
    const cover = await readImage(formData.get(`sampleCover-${bookId}`));
    if (cover === false) return { ok: false as const, error: "invalid" as const };
    if (cover) sampleCovers.set(bookId, cover);
    const limit = Number(read(formData, `samplePageLimit-${bookId}`) || 5);
    const title = read(formData, `sampleTitle-${bookId}`).slice(0, 180);
    if (!Number.isInteger(limit) || limit < 1 || limit > 10 || !title) return { ok: false as const, error: "invalid" as const };
    sampleLimits.set(bookId, limit);
    sampleTitles.set(bookId, title);
    const file = formData.get(`samplePreview-${bookId}`);
    if (!(file instanceof File) || !file.size) continue;
    if (file.size > 10_000_000 || file.type !== "application/pdf") return { ok: false as const, error: "invalid" as const };
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-") return { ok: false as const, error: "invalid" as const };
    try {
      const pdf = await PDFDocument.load(bytes, { ignoreEncryption: false });
      if (pdf.getPageCount() < 1) return { ok: false as const, error: "invalid" as const };
    } catch { return { ok: false as const, error: "invalid" as const }; }
    samplePreviews.set(bookId, { bytes, name: file.name.replace(/[\\/\0]/g, "_").slice(0, 255) });
  }
  const allBooks = await prisma.books.findMany({ where: { courseId, isVisible: true, filePath: { not: null } }, select: { id: true }, orderBy: [{ subject: "asc" }, { sortOrder: "asc" }] });
  const savedCovers = await prisma.storeProductSample.findMany({ where: { product: { courseId }, bookId: { in: sampleBookIds } }, select: { bookId: true, coverData: true } });
  const covers = new Map(savedCovers.filter((item) => item.coverData).map((item) => [item.bookId, new Uint8Array(item.coverData!)]));
  for (const [bookId, cover] of sampleCovers) covers.set(bookId, cover.bytes);
  const completeCovers = allBooks.length > 0 && allBooks.every((book) => sampleBookIds.includes(book.id) && covers.has(book.id));
  const composite = completeCovers ? await composeStoreCover(allBooks.map((book) => covers.get(book.id)!)) : null;
  await prisma.$transaction(async (tx) => {
    const product = await tx.storeProduct.upsert({
    where: { courseId },
    create: {
      courseId,
      titleAr,
      titleEn,
      subtitleAr: read(formData, "subtitleAr").slice(0, 240) || null,
      subtitleEn: read(formData, "subtitleEn").slice(0, 240) || null,
      descriptionAr: read(formData, "descriptionAr").slice(0, 10_000) || null,
      descriptionEn: read(formData, "descriptionEn").slice(0, 10_000) || null,
      priceHalalas: price,
      existingStudentPriceHalalas: null,
      compareAtHalalas: compareAt,
      isPublished: ["on", "true"].includes(read(formData, "isPublished")),
      unpublishAt,
      accessEndMode,
      accessEndAt: accessEndMode === "DATE" ? accessEndAt : null,
      accessCanBeExtended,
      coverData: composite, coverMimeType: composite ? "image/webp" : null, coverFileName: composite ? "course-books.webp" : null,
    },
    update: {
      titleAr,
      titleEn,
      subtitleAr: read(formData, "subtitleAr").slice(0, 240) || null,
      subtitleEn: read(formData, "subtitleEn").slice(0, 240) || null,
      descriptionAr: read(formData, "descriptionAr").slice(0, 10_000) || null,
      descriptionEn: read(formData, "descriptionEn").slice(0, 10_000) || null,
      priceHalalas: price,
      existingStudentPriceHalalas: null,
      compareAtHalalas: compareAt,
      isPublished: ["on", "true"].includes(read(formData, "isPublished")),
      unpublishAt,
      accessEndMode,
      accessEndAt: accessEndMode === "DATE" ? accessEndAt : null,
      accessCanBeExtended,
      coverData: composite, coverMimeType: composite ? "image/webp" : null, coverFileName: composite ? "course-books.webp" : null,
    },
    select: { id: true },
  });


    await tx.storeProductFeature.deleteMany({ where: { productId: product.id } });
    await tx.storeProductAudiencePrice.deleteMany({ where: { productId: product.id } });
    if (tiers.length) await tx.storeProductAudiencePrice.createMany({ data: tiers.map(({ audienceCourseId, priceHalalas, compareAtHalalas }) => ({ productId: product.id, audienceCourseId, priceHalalas: priceHalalas!, compareAtHalalas })) });
    await tx.storeProductSample.deleteMany({ where: { productId: product.id, ...(sampleBookIds.length ? { bookId: { notIn: sampleBookIds } } : {}) } });
    for (const [index, bookId] of sampleBookIds.entries()) {
      const cover = sampleCovers.get(bookId);
      const preview = samplePreviews.get(bookId);
      const title = sampleTitles.get(bookId)!;
      const pageLimit = sampleLimits.get(bookId)!;
      await tx.storeProductSample.upsert({
        where: { productId_bookId: { productId: product.id, bookId } },
        create: { productId: product.id, bookId, title, pageLimit, sortOrder: index, ...(preview ? { previewData: preview.bytes, previewFileName: preview.name } : {}), ...(cover ? { coverData: cover.bytes, coverMimeType: cover.mimeType, coverFileName: cover.name } : {}) },
        update: { title, pageLimit, sortOrder: index, ...(preview ? { previewData: preview.bytes, previewFileName: preview.name } : {}), ...(cover ? { coverData: cover.bytes, coverMimeType: cover.mimeType, coverFileName: cover.name } : {}) },
      });
    }
    if (featuresAr.length) {
      await tx.storeProductFeature.createMany({ data: featuresAr.map((labelAr, index) => ({ productId: product.id, labelAr: labelAr.slice(0, 180), labelEn: (featuresEn[index] || labelAr).slice(0, 180), sortOrder: index })) });
    }
  }, { timeout: 30_000 });

  revalidatePath("/store");
  revalidatePath("/admin/store");
  return { ok: true as const };
}

export type SaveStoreMediaResult = { ok: true } | { ok: false; error: "FORBIDDEN" | "INVALID_IMAGE" | "MISSING_IMAGE" | "INVALID_REVIEW" | "INVALID_RATING" | "INVALID_SCORE" | "INVALID_SORT" | "SAVE_FAILED" };

export async function saveStoreProductMedia(formData: FormData): Promise<SaveStoreMediaResult> {
  const actor = await getAdminActor({ isRootAdmin: true });
  if (!actor) return { ok: false, error: "FORBIDDEN" };
  const kind = read(formData, "kind");
  const file = await readImage(formData.get("image"));
  if (kind !== "TESTIMONIAL" && kind !== "STUDENT_SCORE") return { ok: false, error: "INVALID_REVIEW" };
  if (file === false) return { ok: false, error: "INVALID_IMAGE" };
  if (kind === "STUDENT_SCORE" && !file) return { ok: false, error: "MISSING_IMAGE" };
  const studentName = read(formData, "studentName").slice(0, 180);
  const reviewTextAr = read(formData, "reviewTextAr").slice(0, 10_000);
  const reviewTextEn = read(formData, "reviewTextEn").slice(0, 10_000);
  const rating = Number(read(formData, "rating"));
  const examType = read(formData, "examType");
  const scoreText = read(formData, "score");
  const score = Number(scoreText);
  if (kind === "TESTIMONIAL" && (!studentName || !reviewTextAr)) return { ok: false, error: "INVALID_REVIEW" };
  if (kind === "TESTIMONIAL" && (!Number.isInteger(rating) || rating < 1 || rating > 5)) return { ok: false, error: "INVALID_RATING" };
  if (kind === "STUDENT_SCORE" && (!scoreText || !((examType === "EARLY" && Number.isInteger(score) && score >= 0 && score <= 1000) || (examType === "STANDARD" && Number.isInteger(score) && score >= 0 && score <= 100)))) return { ok: false, error: "INVALID_SCORE" };
  const sortOrder = Number(read(formData, "sortOrder") || 0);
  if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 10_000) return { ok: false, error: "INVALID_SORT" };
  let normalizedScoreImage: Uint8Array<ArrayBuffer> | null = null;
  if (kind === "STUDENT_SCORE" && file) {
    try { normalizedScoreImage = await squareStoreImage(file.bytes); }
    catch { return { ok: false, error: "INVALID_IMAGE" }; }
  }
  try { await prisma.storeProductMedia.create({
    data: {
      kind,
      titleAr: read(formData, "titleAr").slice(0, 180) || null,
      titleEn: read(formData, "titleEn").slice(0, 180) || null,
      studentName: kind === "TESTIMONIAL" ? studentName : null,
      reviewTextAr: kind === "TESTIMONIAL" ? reviewTextAr : null,
      reviewTextEn: kind === "TESTIMONIAL" ? reviewTextEn || null : null,
      rating: kind === "TESTIMONIAL" ? rating : null,
      examType: kind === "STUDENT_SCORE" ? examType : null,
      score: kind === "STUDENT_SCORE" ? score : null,
      ...(file ? { imageData: normalizedScoreImage ?? file.bytes, imageMimeType: normalizedScoreImage ? "image/webp" : file.mimeType, fileName: file.name } : {}),
      sortOrder,
    },
  }); } catch (error) {
    console.error("[ghasham] Store media save failed", { type: error instanceof Error ? error.name : "unknown" });
    return { ok: false, error: "SAVE_FAILED" };
  }
  revalidatePath("/store");
  revalidatePath("/admin/store");
  revalidatePath("/admin/store/reviews");
  revalidatePath("/admin/store/scores");
  return { ok: true };
}

export async function deleteStoreProductMedia(formData: FormData) {
  const actor = await getAdminActor({ isRootAdmin: true });
  if (!actor) return;
  const id = read(formData, "id");
  if (!id) return;
  await prisma.storeProductMedia.deleteMany({ where: { id } });
  revalidatePath("/store");
  revalidatePath("/admin/store");
  revalidatePath("/admin/store/reviews");
  revalidatePath("/admin/store/scores");
}

export async function setStoreMediaVisibility(formData: FormData) {
  const actor = await getAdminActor({ isRootAdmin: true });
  if (!actor) return;
  const id = read(formData, "id");
  if (!id) return;
  await prisma.storeProductMedia.updateMany({ where: { id }, data: { isVisible: read(formData, "isVisible") === "true" } });
  revalidatePath("/store");
  revalidatePath("/admin/store");
  revalidatePath("/admin/store/reviews");
  revalidatePath("/admin/store/scores");
}

export async function saveStoreCoupon(formData: FormData) {
  const actor = await getAdminActor({ isRootAdmin: true });
  if (!actor) return;
  const code = read(formData, "code").toUpperCase();
  const productIds = [...new Set(formData.getAll("productIds").map(String).map((value) => value.trim()).filter(Boolean))].slice(0, 100);
  const kind = read(formData, "kind");
  const rawValue = Number(read(formData, "value"));
  const value = kind === "FIXED_HALALAS" ? Math.round(rawValue * 100) : rawValue;
  const maxUsesRaw = read(formData, "maxUses");
  const boundUserId = read(formData, "boundUserId") || null;
  const maxUses = maxUsesRaw ? Number(maxUsesRaw) : null;
  const startsAtText = read(formData, "startsAt");
  const expiresAtText = read(formData, "expiresAt");
  const startsAt = startsAtText ? new Date(startsAtText) : null;
  const expiresAt = expiresAtText ? new Date(expiresAtText) : null;
  if (!/^[A-Z0-9_-]{3,64}$/.test(code) || (kind !== "PERCENT" && kind !== "FIXED_HALALAS") || !Number.isFinite(rawValue) || !Number.isSafeInteger(value) || (kind === "FIXED_HALALAS" && Math.abs(rawValue * 100 - value) > 0.000001) || value <= 0 || (kind === "PERCENT" && value > 100) || (maxUses !== null && (!Number.isInteger(maxUses) || maxUses < 1 || maxUses > 1_000_000)) || (startsAt && Number.isNaN(startsAt.getTime())) || (expiresAt && Number.isNaN(expiresAt.getTime())) || (startsAt && expiresAt && expiresAt <= startsAt)) return;
  if (productIds.length && (await prisma.storeProduct.count({ where: { id: { in: productIds } } })) !== productIds.length) return;
  if (boundUserId && !(await prisma.user.findFirst({ where: { id: boundUserId, isAdmin: false, permissions: "0" }, select: { id: true } }))) return;
  await prisma.$transaction(async (tx) => {
    const coupon = await tx.storeCoupon.upsert({
      where: { code },
      create: { code, productId: null, boundUserId, maxUses, kind, value, startsAt, expiresAt, isActive: ["on", "true"].includes(read(formData, "isActive")) },
      update: { productId: null, boundUserId, maxUses, kind, value, startsAt, expiresAt, isActive: ["on", "true"].includes(read(formData, "isActive")) },
      select: { id: true },
    });
    await tx.storeCouponProduct.deleteMany({ where: { couponId: coupon.id } });
    if (productIds.length) await tx.storeCouponProduct.createMany({ data: productIds.map((productId) => ({ couponId: coupon.id, productId })) });
  });
  revalidatePath("/store");
  revalidatePath("/admin/store");
  revalidatePath("/admin/store/coupons");
}

export async function deleteStoreCoupon(formData: FormData) {
  const actor = await getAdminActor({ isRootAdmin: true });
  if (!actor) return;
  const id = read(formData, "id");
  if (!id) return;
  await prisma.storeCoupon.deleteMany({ where: { id } });
  revalidatePath("/admin/store");
}
