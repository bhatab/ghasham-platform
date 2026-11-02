import "server-only";

import { createHash } from "node:crypto";
import {
  mkdir,
  readdir,
  readFile,
  rename,
  stat,
  unlink,
  writeFile,
} from "node:fs/promises";
import path from "node:path";

export const PAPER_PDF_CACHE_TTL_MS =
  5 * 24 * 60 * 60 * 1000;

export const PAPER_PDF_CACHE_MAX_BYTES =
  5 * 1024 * 1024 * 1024;

const CACHE_DIRECTORY =
  process.env.PAPER_PDF_CACHE_DIR?.trim() ||
  path.join(process.cwd(), ".cache", "paper-pdf");

type CacheEntry = {
  path: string;
  name: string;
  size: number;
  mtimeMs: number;
};

const CACHE_CLEANUP_INTERVAL_MS = 5 * 60 * 1000;
let cleanupPromise: Promise<void> | null = null;
let lastCleanupAt = 0;

function cacheFileName(cacheKey: string) {
  const hash = createHash("sha256")
    .update(cacheKey)
    .digest("hex");

  return `${hash}.pdf`;
}

function cachePath(cacheKey: string) {
  return path.join(
    CACHE_DIRECTORY,
    cacheFileName(cacheKey),
  );
}

async function ensureCacheDirectory() {
  await mkdir(CACHE_DIRECTORY, {
    recursive: true,
  });
}

async function listCacheEntries() {
  await ensureCacheDirectory();

  const names = await readdir(CACHE_DIRECTORY);
  const entries: CacheEntry[] = [];

  for (const name of names) {
    if (!name.endsWith(".pdf")) {
      continue;
    }

    const filePath = path.join(
      CACHE_DIRECTORY,
      name,
    );

    try {
      const info = await stat(filePath);

      if (!info.isFile()) {
        continue;
      }

      entries.push({
        path: filePath,
        name,
        size: info.size,
        mtimeMs: info.mtimeMs,
      });
    } catch {
      // It may have been removed by another cleanup.
    }
  }

  return entries;
}

async function removeQuietly(filePath: string) {
  try {
    await unlink(filePath);
  } catch {
    // Already gone or not removable.
  }
}

async function runCleanup() {
  const now = Date.now();
  let entries = await listCacheEntries();

  // Rule 1: a cached PDF may live for at most five days.
  const expired = entries.filter(
    (entry) =>
      now - entry.mtimeMs >=
      PAPER_PDF_CACHE_TTL_MS,
  );

  await Promise.all(
    expired.map((entry) =>
      removeQuietly(entry.path),
    ),
  );

  if (expired.length > 0) {
    const expiredNames = new Set(
      expired.map((entry) => entry.name),
    );

    entries = entries.filter(
      (entry) =>
        !expiredNames.has(entry.name),
    );
  }

  // Rule 2: total cache may never intentionally stay above 5 GiB.
  // Remove the oldest files first until it fits.
  let totalBytes = entries.reduce(
    (sum, entry) => sum + entry.size,
    0,
  );

  if (
    totalBytes <= PAPER_PDF_CACHE_MAX_BYTES
  ) {
    return;
  }

  entries.sort(
    (a, b) => a.mtimeMs - b.mtimeMs,
  );

  for (const entry of entries) {
    if (
      totalBytes <=
      PAPER_PDF_CACHE_MAX_BYTES
    ) {
      break;
    }

    await removeQuietly(entry.path);
    totalBytes -= entry.size;
  }
}

export async function cleanupPaperPdfCache(force = false) {
  if (cleanupPromise) return cleanupPromise;
  // Cache hits only need to validate their own TTL. A full directory scan for
  // every hit becomes expensive as the number of cached PDFs grows.
  if (!force && Date.now() - lastCleanupAt < CACHE_CLEANUP_INTERVAL_MS) return;

  cleanupPromise = runCleanup().then(() => {
    lastCleanupAt = Date.now();
  }).finally(() => {
    cleanupPromise = null;
  });

  return cleanupPromise;
}

export async function readPaperPdfCache(
  cacheKey: string,
) {
  await cleanupPaperPdfCache();

  const filePath = cachePath(cacheKey);

  try {
    const info = await stat(filePath);

    if (
      Date.now() - info.mtimeMs >=
      PAPER_PDF_CACHE_TTL_MS
    ) {
      await removeQuietly(filePath);
      return null;
    }

    return await readFile(filePath);
  } catch {
    return null;
  }
}

export async function writePaperPdfCache(
  cacheKey: string,
  pdf: Buffer,
) {
  await ensureCacheDirectory();

  const destination = cachePath(cacheKey);
  const temporary = `${destination}.${process.pid}.${Date.now()}.tmp`;

  await writeFile(temporary, pdf);
  await rename(temporary, destination);

  // The new file may have pushed the cache above 5 GiB.
  await cleanupPaperPdfCache(true);

  // If the new file itself was evicted because the cache limit was hit,
  // the caller still has the generated Buffer and can return it.
}

export function getPaperPdfCacheDirectory() {
  return CACHE_DIRECTORY;
}
