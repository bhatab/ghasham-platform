import "server-only";

import path from "node:path";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";

export type AdminVideoUpload = {
  id: string;
  userId: string;
  lessonId: string;
  instructorId: string;
  freeExplanationLessonId?: string;
  fileName: string;
  fileSize: number;
  offset: number;
  chunkSha256?: string[];
  state: "uploading" | "processing" | "ready" | "failed";
  eventId: string | null;
  createdAt: string;
  updatedAt: string;
  errorCode?: string;
  errorDetail?: string;
  cutRange?: { startMs: number; endMs: number } | null;
};

const root = process.env.GHASHAM_DATA_PATH?.trim() || path.join(process.cwd(), "storage", "video-uploads");
export const adminVideoUploadRoot = root;
const safeId = (id: string) => /^[0-9a-f-]{36}$/i.test(id);
export const uploadDirectory = (id: string) => {
  if (!safeId(id)) throw new Error("INVALID_UPLOAD_ID");
  return path.join(/*turbopackIgnore: true*/ root, id);
};
export const uploadVideoPath = (id: string) => path.join(uploadDirectory(id), "source.part");
const manifestPath = (id: string) => path.join(uploadDirectory(id), "manifest.json");

export async function statUploadFileOrNull(filePath: string) {
  try { return await stat(filePath); }
  catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") return null;
    throw error;
  }
}

export async function createVideoUpload(manifest: AdminVideoUpload) {
  const directory = uploadDirectory(manifest.id);
  await mkdir(directory, { recursive: true, mode: 0o700 });
  await writeVideoUpload(manifest);
}

export async function readVideoUpload(id: string): Promise<AdminVideoUpload | null> {
  try {
    const value = JSON.parse(await readFile(manifestPath(id), "utf8")) as unknown;
    if (!value || typeof value !== "object" || !("id" in value) || typeof value.id !== "string" || value.id !== id || !safeId(value.id)) return null;
    return value as AdminVideoUpload;
  } catch (error) {
    if (error instanceof SyntaxError || (error && typeof error === "object" && "code" in error && error.code === "ENOENT")) return null;
    throw error;
  }
}

export async function writeVideoUpload(manifest: AdminVideoUpload) {
  const destination = manifestPath(manifest.id);
  const temporary = `${destination}.${process.pid}.${randomUUID()}.tmp`;
  await writeFile(temporary, JSON.stringify(manifest), { mode: 0o600 });
  await rename(temporary, destination);
}

export async function deleteVideoUpload(id: string) {
  await rm(uploadDirectory(id), { recursive: true, force: true });
}

export async function listVideoUploads(lessonId: string, instructorId: string, userId: string) {
  await mkdir(root, { recursive: true, mode: 0o700 });
  const { readdir } = await import("node:fs/promises");
  const entries = await readdir(/*turbopackIgnore: true*/ root, { withFileTypes: true });
  const results: AdminVideoUpload[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || !safeId(entry.name)) continue;
    const manifest = await readVideoUpload(entry.name);
    if (manifest?.lessonId === lessonId && manifest.instructorId === instructorId && manifest.userId === userId && manifest.state !== "ready") results.push(manifest);
  }
  return results.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}
