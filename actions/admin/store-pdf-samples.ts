"use server";

import { revalidatePath } from "next/cache";
import { PDFDocument } from "pdf-lib";
import { getAdminCourseActor } from "@/lib/admin";
import prisma from "@/lib/prisma";

const subjects = ["math", "physics", "chemistry", "biology"] as const;
type Result = { ok: true } | { ok: false; error: "forbidden" | "product" | "invalid" | "fileRequired" | "invalidPdf" | "tooLarge" | "saveFailed" };
const read = (data: FormData, key: string) => String(data.get(key) ?? "").trim();

export async function saveStorePdfSample(data: FormData): Promise<Result> {
  const courseId = read(data, "courseId");
  if (!courseId || !(await getAdminCourseActor(courseId, { permission: "COURSES_EDIT" }))) return { ok: false, error: "forbidden" };
  const product = await prisma.storeProduct.findUnique({ where: { courseId }, select: { id: true, course: { select: { shortCode: true } } } });
  if (!product) return { ok: false, error: "product" };
  const id = read(data, "id");
  const existing = id ? await prisma.storePdfSample.findFirst({ where: { id, productId: product.id }, select: { id: true } }) : null;
  if (id && !existing) return { ok: false, error: "invalid" };
  const subject = read(data, "subject");
  const title = read(data, "title");
  const pageLimit = Number(read(data, "pageLimit"));
  const sortOrder = Number(read(data, "sortOrder"));
  if (!subjects.some((value) => value === subject) || !title || title.length > 180 || !Number.isInteger(pageLimit) || pageLimit < 1 || pageLimit > 10 || !Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 10000) return { ok: false, error: "invalid" };
  const file = data.get("file");
  if ((!file || !(file instanceof File) || !file.size) && !existing) return { ok: false, error: "fileRequired" };
  let upload: { previewData: Uint8Array<ArrayBuffer>; previewFileName: string } | undefined;
  if (file instanceof File && file.size) {
    if (file.size > 20_000_000) return { ok: false, error: "tooLarge" };
    if (!/\.pdf$/i.test(file.name) || (file.type && file.type !== "application/pdf" && file.type !== "application/octet-stream")) return { ok: false, error: "invalidPdf" };
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-") return { ok: false, error: "invalidPdf" };
    try { if ((await PDFDocument.load(bytes, { ignoreEncryption: false })).getPageCount() < 1) return { ok: false, error: "invalidPdf" }; }
    catch { return { ok: false, error: "invalidPdf" }; }
    upload = { previewData: bytes, previewFileName: file.name.replace(/[\\/\0-\x1f\x7f]/g, "_").slice(0, 255) };
  }
  try {
    const fields = { subject: subject as (typeof subjects)[number], title, pageLimit, sortOrder, isVisible: read(data, "isVisible") === "true", ...upload };
    if (existing) await prisma.storePdfSample.update({ where: { id: existing.id }, data: fields });
    else await prisma.storePdfSample.create({ data: { productId: product.id, ...fields, ...upload! } });
  } catch { return { ok: false, error: "saveFailed" }; }
  revalidatePath(`/admin/store/products/${courseId}/samples`);
  revalidatePath("/store");
  revalidatePath(`/store/${product.course.shortCode}/samples`);
  return { ok: true };
}

export async function deleteStorePdfSample(courseId: string, id: string): Promise<Result> {
  if (!(await getAdminCourseActor(courseId, { permission: "COURSES_EDIT" }))) return { ok: false, error: "forbidden" };
  const course = await prisma.availableCourses.findUnique({ where: { id: courseId }, select: { shortCode: true } });
  try {
    const result = await prisma.storePdfSample.deleteMany({ where: { id, product: { courseId } } });
    if (!result.count) return { ok: false, error: "invalid" };
  } catch { return { ok: false, error: "saveFailed" }; }
  revalidatePath(`/admin/store/products/${courseId}/samples`);
  revalidatePath("/store");
  if (course) revalidatePath(`/store/${course.shortCode}/samples`);
  return { ok: true };
}
