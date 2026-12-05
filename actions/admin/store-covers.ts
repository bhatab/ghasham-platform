"use server";

import { revalidatePath } from "next/cache";
import { getAdminCourseActor } from "@/lib/admin";
import { composeStoreCover } from "@/lib/store-images";
import { readStoreCoverImage } from "@/lib/store-cover-validation";
import prisma from "@/lib/prisma";

const subjects = ["math", "physics", "chemistry", "biology"] as const;
const kinds = ["FOUNDATION", "COLLECTIONS"] as const;
type Subject = (typeof subjects)[number];
type Kind = (typeof kinds)[number];
type ErrorCode = "forbidden" | "product" | "invalid" | "missingFile" | "invalidImage" | "tooLarge" | "notSquare" | "tooSmall" | "incomplete" | "generateFailed" | "saveFailed";
type Result = { ok: true } | { ok: false; error: ErrorCode };

async function context(courseId: string) {
  if (!(await getAdminCourseActor(courseId, { permission: "COURSES_EDIT" }))) return null;
  return prisma.storeProduct.findUnique({ where: { courseId }, select: { id: true, course: { select: { shortCode: true } } } });
}
function refresh(courseId: string, shortCode: string) {
  revalidatePath(`/admin/store/products/${courseId}`);
  revalidatePath(`/admin/store/products/${courseId}/covers`);
  revalidatePath("/store");
  revalidatePath(`/store/${shortCode}`);
}

export async function saveStoreCoverSlot(data: FormData): Promise<Result> {
  const courseId = String(data.get("courseId") ?? "");
  const subject = String(data.get("subject") ?? "") as Subject;
  const kind = String(data.get("kind") ?? "") as Kind;
  if (!subjects.includes(subject) || !kinds.includes(kind)) return { ok: false, error: "invalid" };
  const product = await context(courseId);
  if (!product) return { ok: false, error: "forbidden" };
  const image = await readStoreCoverImage(data.get("file"), 2_000_000, false);
  if (image.error) return { ok: false, error: image.error };
  try {
    await prisma.$transaction(async (tx) => {
      await tx.storeProductCoverSlot.upsert({ where: { productId_subject_kind: { productId: product.id, subject, kind } }, create: { productId: product.id, subject, kind, imageData: image.bytes, imageMimeType: image.mimeType, imageFileName: image.fileName }, update: { imageData: image.bytes, imageMimeType: image.mimeType, imageFileName: image.fileName, legacySampleId: null } });
      await tx.storeProduct.update({ where: { id: product.id }, data: { coverData: null, coverMimeType: null, coverFileName: null } });
    });
  } catch { return { ok: false, error: "saveFailed" }; }
  refresh(courseId, product.course.shortCode);
  return { ok: true };
}

export async function removeStoreCoverSlot(courseId: string, subject: Subject, kind: Kind): Promise<Result> {
  if (!subjects.includes(subject) || !kinds.includes(kind)) return { ok: false, error: "invalid" };
  const product = await context(courseId);
  if (!product) return { ok: false, error: "forbidden" };
  try {
    await prisma.$transaction(async (tx) => {
      await tx.storeProductCoverSlot.update({ where: { productId_subject_kind: { productId: product.id, subject, kind } }, data: { imageData: null, imageMimeType: null, imageFileName: null, legacySampleId: null } });
      await tx.storeProduct.update({ where: { id: product.id }, data: { coverData: null, coverMimeType: null, coverFileName: null } });
    });
  } catch { return { ok: false, error: "saveFailed" }; }
  refresh(courseId, product.course.shortCode);
  return { ok: true };
}

export async function generateStoreCover(courseId: string): Promise<Result> {
  const product = await context(courseId);
  if (!product) return { ok: false, error: "forbidden" };
  const slots = await prisma.storeProductCoverSlot.findMany({ where: { productId: product.id }, select: { subject: true, kind: true, imageData: true } });
  const ordered = subjects.flatMap((subject) => kinds.map((kind) => slots.find((slot) => slot.subject === subject && slot.kind === kind)?.imageData));
  if (ordered.some((image) => !image)) {
    await prisma.storeProduct.update({ where: { id: product.id }, data: { coverData: null, coverMimeType: null, coverFileName: null } });
    refresh(courseId, product.course.shortCode);
    return { ok: false, error: "incomplete" };
  }
  try {
    const generated = await composeStoreCover(ordered as Uint8Array<ArrayBuffer>[]);
    await prisma.storeProduct.update({ where: { id: product.id }, data: { coverData: generated, coverMimeType: "image/webp", coverFileName: "course-covers.webp" } });
  } catch {
    await prisma.storeProduct.update({ where: { id: product.id }, data: { coverData: null, coverMimeType: null, coverFileName: null } });
    refresh(courseId, product.course.shortCode);
    return { ok: false, error: "generateFailed" };
  }
  refresh(courseId, product.course.shortCode);
  return { ok: true };
}

export async function saveManualStoreCover(data: FormData): Promise<Result> {
  const courseId = String(data.get("courseId") ?? "");
  const product = await context(courseId);
  if (!product) return { ok: false, error: "forbidden" };
  const image = await readStoreCoverImage(data.get("file"), 5_000_000, true);
  if (image.error) return { ok: false, error: image.error };
  try { await prisma.storeProduct.update({ where: { id: product.id }, data: { manualCoverData: image.bytes, manualCoverFileName: image.fileName, manualCoverUpdatedAt: new Date(), coverSource: "MANUAL" } }); }
  catch { return { ok: false, error: "saveFailed" }; }
  refresh(courseId, product.course.shortCode);
  return { ok: true };
}

export async function chooseStoreCoverSource(courseId: string, source: "GENERATED" | "MANUAL"): Promise<Result> {
  const product = await context(courseId);
  if (!product) return { ok: false, error: "forbidden" };
  if (source !== "GENERATED" && source !== "MANUAL") return { ok: false, error: "invalid" };
  try { await prisma.storeProduct.update({ where: { id: product.id }, data: { coverSource: source } }); }
  catch { return { ok: false, error: "saveFailed" }; }
  refresh(courseId, product.course.shortCode);
  return { ok: true };
}

export async function removeManualStoreCover(courseId: string): Promise<Result> {
  const product = await context(courseId);
  if (!product) return { ok: false, error: "forbidden" };
  try { await prisma.storeProduct.update({ where: { id: product.id }, data: { manualCoverData: null, manualCoverFileName: null, manualCoverUpdatedAt: null, coverSource: "GENERATED" } }); }
  catch { return { ok: false, error: "saveFailed" }; }
  refresh(courseId, product.course.shortCode);
  return { ok: true };
}

export async function assignLegacyStoreCover(courseId: string, sampleId: string, kind: Kind): Promise<Result> {
  if (!kinds.includes(kind)) return { ok: false, error: "invalid" };
  const product = await context(courseId);
  if (!product) return { ok: false, error: "forbidden" };
  const legacy = await prisma.storeProductCoverReview.findFirst({ where: { id: sampleId, productId: product.id }, select: { id: true, imageData: true, imageMimeType: true, imageFileName: true, subject: true } });
  if (!legacy?.imageData || !legacy.imageMimeType) return { ok: false, error: "invalid" };
  try {
    await prisma.$transaction(async (tx) => {
      await tx.storeProductCoverSlot.update({ where: { productId_subject_kind: { productId: product.id, subject: legacy.subject, kind } }, data: { imageData: legacy.imageData, imageMimeType: legacy.imageMimeType, imageFileName: legacy.imageFileName, legacySampleId: legacy.id } });
      await tx.storeProduct.update({ where: { id: product.id }, data: { coverData: null, coverMimeType: null, coverFileName: null } });
    });
  } catch { return { ok: false, error: "saveFailed" }; }
  refresh(courseId, product.course.shortCode);
  return { ok: true };
}
