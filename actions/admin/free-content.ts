"use server";

import { randomUUID } from "crypto";
import fs from "fs/promises";
import path from "path";
import { revalidatePath } from "next/cache";

import { getAdminActor } from "@/lib/admin";
import prisma from "@/lib/prisma";

const FREE_BOOK_DIR = path.join(process.cwd(), "storage", "free-books");
const MAX_BOOK_SIZE = 20 * 1024 * 1024;

export type FreeContentSortKind = "book" | "explanation" | "training" | "mock";

async function guardBookWrite() {
  return getAdminActor({ anyOf: ["BOOKS_CREATE", "BOOKS_EDIT", "FILES_UPLOAD"] });
}

async function guardBookDelete() {
  return getAdminActor({ anyOf: ["BOOKS_DELETE", "FILES_DELETE"] });
}

async function guardFreeContentWrite() {
  return getAdminActor({ permission: "COURSES_EDIT" });
}

function text(formData: FormData, key: string, max = 500) {
  return String(formData.get(key) ?? "").trim().slice(0, max);
}

function checked(formData: FormData, key: string, defaultValue = false) {
  const value = formData.get(key);
  if (value === null) return defaultValue;
  return value === "true" || value === "on" || value === "1";
}

function safeExternalUrl(value: string) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString().slice(0, 1000) : null;
  } catch {
    return null;
  }
}

async function nextFreeSortOrder(kind: "book" | "explanation" | "test") {
  const row = kind === "book"
    ? await prisma.freeBook.aggregate({ _max: { sortOrder: true } })
    : kind === "explanation"
      ? await prisma.freeExplanation.aggregate({ _max: { sortOrder: true } })
      : await prisma.freeTestSource.aggregate({ _max: { sortOrder: true } });
  return (row._max.sortOrder ?? -1) + 1;
}

function revalidateFreeContent() {
  revalidatePath("/free-content");
  revalidatePath("/admin/free-content");
}

function storedFreeBookPath(id: string) {
  return path.join(FREE_BOOK_DIR, `${id}.pdf`);
}

async function savePdf(id: string, file: File) {
  if (file.size <= 0 || file.size > MAX_BOOK_SIZE) return null;
  const extension = path.extname(file.name).toLowerCase();
  if (extension !== ".pdf") return null;
  if (file.type && file.type !== "application/pdf" && file.type !== "application/octet-stream") return null;

  const data = Buffer.from(await file.arrayBuffer());
  if (data.length < 5 || data.subarray(0, 5).toString("ascii") !== "%PDF-") return null;

  await fs.mkdir(FREE_BOOK_DIR, { recursive: true });
  const finalPath = storedFreeBookPath(id);
  const tempPath = `${finalPath}.${randomUUID()}.tmp`;
  await fs.writeFile(tempPath, data, { flag: "wx", mode: 0o600 });
  await fs.rename(tempPath, finalPath);
  return `/api/free-content/books/${id}`;
}

export async function saveFreeBook(formData: FormData): Promise<void> {
  const actor = await guardBookWrite();
  if (!actor) return;
  const id = text(formData, "id", 191) || randomUUID();
  const title = text(formData, "title", 180);
  const sourceType = text(formData, "sourceType", 20);
  if (!title || (sourceType !== "upload" && sourceType !== "external")) return;

  const existing = await prisma.freeBook.findUnique({ where: { id } });
  let filePath = existing?.filePath ?? null;
  let externalUrl: string | null = null;

  if (sourceType === "upload") {
    const file = formData.get("file") instanceof File ? formData.get("file") as File : null;
    if (file?.size) filePath = await savePdf(id, file);
    if (!filePath) return;
  } else {
    externalUrl = safeExternalUrl(text(formData, "externalUrl", 1000));
    if (!externalUrl) return;
    filePath = null;
    if (existing?.filePath) await fs.unlink(storedFreeBookPath(id)).catch(() => undefined);
  }

  const createSortOrder = existing ? existing.sortOrder : await nextFreeSortOrder("book");
  await prisma.freeBook.upsert({
    where: { id },
    create: {
      id,
      title,
      externalUrl,
      filePath,
      isVisible: checked(formData, "isVisible", true),
      sortOrder: createSortOrder,
    },
    update: {
      title,
      externalUrl,
      filePath,
      isVisible: checked(formData, "isVisible", existing?.isVisible ?? true),
      sortOrder: existing?.sortOrder ?? createSortOrder,
    },
  });
  revalidateFreeContent();
}

export async function deleteFreeBook(formData: FormData): Promise<void> {
  const actor = await guardBookDelete();
  if (!actor) return;
  const id = text(formData, "id", 191);
  if (!id) return;
  await prisma.freeBook.delete({ where: { id } }).catch(() => undefined);
  await fs.unlink(storedFreeBookPath(id)).catch(() => undefined);
  revalidateFreeContent();
}

export async function saveFreeExplanation(formData: FormData): Promise<void> {
  const actor = await guardFreeContentWrite();
  if (!actor) return;
  const id = text(formData, "id", 191) || randomUUID();
  const name = text(formData, "name", 180);
  if (!name) return;
  const existing = await prisma.freeExplanation.findUnique({ where: { id }, select: { isVisible: true, sortOrder: true } });
  const createSortOrder = existing ? existing.sortOrder : await nextFreeSortOrder("explanation");
  await prisma.freeExplanation.upsert({
    where: { id },
    create: {
      id,
      name,
      isVisible: checked(formData, "isVisible", true),
      sortOrder: createSortOrder,
    },
    update: {
      name,
      isVisible: checked(formData, "isVisible", existing?.isVisible ?? true),
      sortOrder: existing?.sortOrder ?? createSortOrder,
    },
  });
  revalidateFreeContent();
}

export async function deleteFreeExplanation(formData: FormData): Promise<void> {
  const actor = await guardFreeContentWrite();
  if (!actor) return;
  const id = text(formData, "id", 191);
  if (!id) return;
  await prisma.freeExplanation.delete({ where: { id } }).catch(() => undefined);
  revalidateFreeContent();
}

export async function saveFreeExplanationLesson(formData: FormData): Promise<void> {
  const actor = await guardFreeContentWrite();
  if (!actor) return;
  const explanationId = text(formData, "explanationId", 191);
  const id = text(formData, "id", 191) || randomUUID();
  const title = text(formData, "title", 180);
  const description = text(formData, "description", 2000);
  if (!explanationId || !title || !(await prisma.freeExplanation.findUnique({ where: { id: explanationId }, select: { id: true } }))) return;
  const existing = await prisma.freeExplanationLesson.findUnique({ where: { id }, select: { sortOrder: true } });
  const sortOrder = existing?.sortOrder ?? ((await prisma.freeExplanationLesson.aggregate({ where: { explanationId }, _max: { sortOrder: true } }))._max.sortOrder ?? -1) + 1;
  await prisma.freeExplanationLesson.upsert({ where: { id }, create: { id, explanationId, title, description: description || null, sortOrder }, update: { title, description: description || null } });
  revalidatePath(`/admin/free-content/explanations/${explanationId}`);
  revalidatePath(`/free-content/explanations/${explanationId}`);
  revalidatePath("/free-content");
}

export async function deleteFreeExplanationLesson(formData: FormData): Promise<void> {
  const actor = await guardFreeContentWrite();
  if (!actor) return;
  const id = text(formData, "id", 191);
  if (!id) return;
  const lesson = await prisma.freeExplanationLesson.findUnique({ where: { id }, select: { explanationId: true } });
  if (!lesson) return;
  await prisma.freeExplanationLesson.delete({ where: { id } });
  revalidatePath(`/admin/free-content/explanations/${lesson.explanationId}`);
  revalidatePath(`/free-content/explanations/${lesson.explanationId}`);
}

export async function saveFreeTestSource(formData: FormData): Promise<void> {
  const actor = await guardFreeContentWrite();
  if (!actor) return;
  const id = text(formData, "id", 191) || randomUUID();
  const title = text(formData, "title", 180);
  const courseId = text(formData, "courseId", 191);
  const curriculumGroupId = text(formData, "curriculumGroupId", 64);
  if (!title || !courseId || !curriculumGroupId) return;

  const curriculum = await prisma.curriculum.findFirst({
    where: { courseId, groupId: curriculumGroupId, isVisible: true, hasLessons: true, hasOnlineTests: true },
    select: { id: true },
  });
  if (!curriculum) return;
  const existing = await prisma.freeTestSource.findUnique({ where: { id }, select: { sortOrder: true } });
  const createSortOrder = existing ? existing.sortOrder : await nextFreeSortOrder("test");

  await prisma.freeTestSource.upsert({
    where: { id },
    create: {
      id,
      title,
      kind: "course_curriculum",
      courseId,
      curriculumGroupId,
      trainingEnabled: checked(formData, "trainingEnabled", true),
      mockEnabled: checked(formData, "mockEnabled", true),
      isVisible: checked(formData, "isVisible", true),
      sortOrder: createSortOrder,
    },
    update: {
      title,
      kind: "course_curriculum",
      courseId,
      curriculumGroupId,
      trainingEnabled: checked(formData, "trainingEnabled", true),
      mockEnabled: checked(formData, "mockEnabled", true),
      isVisible: checked(formData, "isVisible", true),
      sortOrder: existing?.sortOrder ?? createSortOrder,
    },
  });
  revalidatePath(`/free-content/tests/${id}`);
  revalidateFreeContent();
}

export async function deleteFreeTestSource(formData: FormData): Promise<void> {
  const actor = await guardFreeContentWrite();
  if (!actor) return;
  const id = text(formData, "id", 191);
  const mode = text(formData, "mode", 20);
  if (!id) return;
  const existing = await prisma.freeTestSource.findUnique({ where: { id }, select: { trainingEnabled: true, mockEnabled: true } });
  if (!existing) return;
  if (mode === "training" && existing.mockEnabled) {
    await prisma.freeTestSource.update({ where: { id }, data: { trainingEnabled: false } });
  } else if (mode === "mock" && existing.trainingEnabled) {
    await prisma.freeTestSource.update({ where: { id }, data: { mockEnabled: false } });
  } else {
    await prisma.freeTestSource.delete({ where: { id } });
  }
  revalidateFreeContent();
}


export async function reorderFreeContent(kind: FreeContentSortKind, sourceId: string, targetId: string): Promise<void> {
  const actor = kind === "book" ? await guardBookWrite() : await guardFreeContentWrite();
  if (!actor || !sourceId || !targetId || sourceId === targetId) return;

  if (kind === "book") {
    const rows = await prisma.freeBook.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true }, take: 500 });
    await persistOrder("book", rows.map((row) => row.id), sourceId, targetId);
  } else if (kind === "explanation") {
    const rows = await prisma.freeExplanation.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true }, take: 500 });
    await persistOrder("explanation", rows.map((row) => row.id), sourceId, targetId);
  } else {
    const rows = await prisma.freeTestSource.findMany({
      where: kind === "training" ? { trainingEnabled: true } : { mockEnabled: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true },
      take: 500,
    });
    await persistOrder("test", rows.map((row) => row.id), sourceId, targetId);
  }
  revalidateFreeContent();
}

async function persistOrder(model: "book" | "explanation" | "test", ids: string[], sourceId: string, targetId: string) {
  const sourceIndex = ids.indexOf(sourceId);
  const targetIndex = ids.indexOf(targetId);
  if (sourceIndex < 0 || targetIndex < 0) return;
  const next = [...ids];
  const [moved] = next.splice(sourceIndex, 1);
  next.splice(targetIndex, 0, moved);
  if (model === "book") {
    await prisma.$transaction(next.map((id, sortOrder) => prisma.freeBook.update({ where: { id }, data: { sortOrder } })));
    return;
  }
  if (model === "explanation") {
    await prisma.$transaction(next.map((id, sortOrder) => prisma.freeExplanation.update({ where: { id }, data: { sortOrder } })));
    return;
  }
  await prisma.$transaction(next.map((id, sortOrder) => prisma.freeTestSource.update({ where: { id }, data: { sortOrder } })));
}
