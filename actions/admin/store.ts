"use server";

import { revalidatePath } from "next/cache";

import { getAdminActor } from "@/lib/admin";
import { detectStoreImageMime, STORE_IMAGE_MAX_BYTES } from "@/lib/store-images";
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
  const actor = await getAdminActor({ permission: "COURSES_EDIT" });
  if (!actor) return;

  const courseId = read(formData, "courseId");
  const titleAr = read(formData, "titleAr");
  const titleEn = read(formData, "titleEn");
  const price = parsePrice(read(formData, "price"));
  const studentPriceRaw = read(formData, "existingStudentPrice");
  const studentPrice = studentPriceRaw ? parsePrice(studentPriceRaw) : null;
  const compareAtRaw = read(formData, "compareAtPrice");
  const compareAt = compareAtRaw ? parsePrice(compareAtRaw) : null;
  const bookCount = Number(read(formData, "bookCount"));
  const image = await readImage(formData.get("cover"));

  if (!courseId || !titleAr || !titleEn || titleAr.length > 180 || titleEn.length > 180 || price === null || (studentPriceRaw && (studentPrice === null || studentPrice > price)) || (compareAtRaw && (compareAt === null || compareAt <= price)) || !Number.isInteger(bookCount) || bookCount < 0 || bookCount > 999 || image === false) return;
  if (!(await prisma.availableCourses.findUnique({ where: { id: courseId }, select: { id: true } }))) return;

  const product = await prisma.storeProduct.upsert({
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
      existingStudentPriceHalalas: studentPrice,
      compareAtHalalas: compareAt,
      bookCount,
      isPublished: formData.get("isPublished") === "on",
      ...(image ? { coverData: image.bytes, coverMimeType: image.mimeType, coverFileName: image.name } : {}),
    },
    update: {
      titleAr,
      titleEn,
      subtitleAr: read(formData, "subtitleAr").slice(0, 240) || null,
      subtitleEn: read(formData, "subtitleEn").slice(0, 240) || null,
      descriptionAr: read(formData, "descriptionAr").slice(0, 10_000) || null,
      descriptionEn: read(formData, "descriptionEn").slice(0, 10_000) || null,
      priceHalalas: price,
      existingStudentPriceHalalas: studentPrice,
      compareAtHalalas: compareAt,
      bookCount,
      isPublished: formData.get("isPublished") === "on",
      ...(image ? { coverData: image.bytes, coverMimeType: image.mimeType, coverFileName: image.name } : {}),
    },
    select: { id: true },
  });

  const featuresAr = read(formData, "featuresAr").split("\n").map((value) => value.trim()).filter(Boolean).slice(0, 20);
  const featuresEn = read(formData, "featuresEn").split("\n").map((value) => value.trim()).filter(Boolean).slice(0, 20);
  const sampleBookIds = [...new Set(formData.getAll("sampleBookIds").map(String).filter(Boolean))].slice(0, 80);
  const samplePageLimit = Number(read(formData, "samplePageLimit") || 5);
  if (!Number.isInteger(samplePageLimit) || samplePageLimit < 1 || samplePageLimit > 10) return;
  const validSampleBooks = sampleBookIds.length ? await prisma.books.findMany({ where: { id: { in: sampleBookIds }, courseId, isVisible: true, filePath: { not: null } }, select: { id: true } }) : [];
  if (validSampleBooks.length !== sampleBookIds.length) return;
  const sampleCovers = new Map<string, Exclude<Awaited<ReturnType<typeof readImage>>, null | false>>();
  for (const bookId of sampleBookIds) {
    const cover = await readImage(formData.get(`sampleCover-${bookId}`));
    if (cover === false) return;
    if (cover) sampleCovers.set(bookId, cover);
  }
  await prisma.$transaction(async (tx) => {
    await tx.storeProductFeature.deleteMany({ where: { productId: product.id } });
    await tx.storeProductSample.deleteMany({ where: { productId: product.id, ...(sampleBookIds.length ? { bookId: { notIn: sampleBookIds } } : {}) } });
    for (const [index, bookId] of sampleBookIds.entries()) {
      const cover = sampleCovers.get(bookId);
      await tx.storeProductSample.upsert({
        where: { productId_bookId: { productId: product.id, bookId } },
        create: { productId: product.id, bookId, pageLimit: samplePageLimit, sortOrder: index, ...(cover ? { coverData: cover.bytes, coverMimeType: cover.mimeType, coverFileName: cover.name } : {}) },
        update: { pageLimit: samplePageLimit, sortOrder: index, ...(cover ? { coverData: cover.bytes, coverMimeType: cover.mimeType, coverFileName: cover.name } : {}) },
      });
    }
    if (featuresAr.length) {
      await tx.storeProductFeature.createMany({ data: featuresAr.map((labelAr, index) => ({ productId: product.id, labelAr: labelAr.slice(0, 180), labelEn: (featuresEn[index] || labelAr).slice(0, 180), sortOrder: index })) });
    }
  });

  revalidatePath("/store");
  revalidatePath("/admin/store");
}

export async function saveStoreProductMedia(formData: FormData) {
  const actor = await getAdminActor({ permission: "COURSES_EDIT" });
  if (!actor) return;
  const productId = read(formData, "productId");
  const kind = read(formData, "kind");
  const file = await readImage(formData.get("image"));
  if (!productId || (kind !== "TESTIMONIAL" && kind !== "STUDENT_SCORE") || !file) return;
  const sortOrder = Number(read(formData, "sortOrder") || 0);
  if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 10_000) return;
  await prisma.storeProductMedia.create({
    data: {
      productId,
      kind,
      titleAr: read(formData, "titleAr").slice(0, 180) || null,
      titleEn: read(formData, "titleEn").slice(0, 180) || null,
      imageData: file.bytes,
      imageMimeType: file.mimeType,
      fileName: file.name,
      sortOrder,
    },
  });
  revalidatePath("/store");
  revalidatePath("/admin/store");
}

export async function deleteStoreProductMedia(formData: FormData) {
  const actor = await getAdminActor({ permission: "COURSES_EDIT" });
  if (!actor) return;
  const id = read(formData, "id");
  const productId = read(formData, "productId");
  if (!id || !productId) return;
  await prisma.storeProductMedia.deleteMany({ where: { id, productId } });
  revalidatePath("/store");
  revalidatePath("/admin/store");
}

export async function saveStoreCoupon(formData: FormData) {
  const actor = await getAdminActor({ permission: "COURSES_EDIT" });
  if (!actor) return;
  const code = read(formData, "code").toUpperCase();
  const productId = read(formData, "productId") || null;
  const kind = read(formData, "kind");
  const value = Number(read(formData, "value"));
  const maxUsesRaw = read(formData, "maxUses");
  const boundUserId = read(formData, "boundUserId") || null;
  const maxUses = maxUsesRaw ? Number(maxUsesRaw) : null;
  const startsAtText = read(formData, "startsAt");
  const expiresAtText = read(formData, "expiresAt");
  const startsAt = startsAtText ? new Date(startsAtText) : null;
  const expiresAt = expiresAtText ? new Date(expiresAtText) : null;
  if (!/^[A-Z0-9_-]{3,64}$/.test(code) || (kind !== "PERCENT" && kind !== "FIXED_HALALAS") || !Number.isInteger(value) || value <= 0 || (kind === "PERCENT" && value > 100) || (maxUses !== null && (!Number.isInteger(maxUses) || maxUses < 1 || maxUses > 1_000_000)) || (startsAt && Number.isNaN(startsAt.getTime())) || (expiresAt && Number.isNaN(expiresAt.getTime())) || (startsAt && expiresAt && expiresAt <= startsAt)) return;
  if (productId && !(await prisma.storeProduct.findUnique({ where: { id: productId }, select: { id: true } }))) return;
  if (boundUserId && !(await prisma.user.findFirst({ where: { id: boundUserId, isAdmin: false, permissions: "0" }, select: { id: true } }))) return;
  await prisma.storeCoupon.upsert({
    where: { code },
    create: { code, productId, boundUserId, maxUses, kind, value, startsAt, expiresAt, isActive: formData.get("isActive") === "on" },
    update: { productId, boundUserId, maxUses, kind, value, startsAt, expiresAt, isActive: formData.get("isActive") === "on" },
  });
  revalidatePath("/store");
  revalidatePath("/admin/store");
}

export async function deleteStoreCoupon(formData: FormData) {
  const actor = await getAdminActor({ permission: "COURSES_EDIT" });
  if (!actor) return;
  const id = read(formData, "id");
  if (!id) return;
  await prisma.storeCoupon.deleteMany({ where: { id } });
  revalidatePath("/admin/store");
}
