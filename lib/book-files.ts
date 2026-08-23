import path from "path";

/** Builds the authenticated download URL for a book that already has a stored file. */
export function getProtectedBookUrl(book: { id: string; filePath: string | null }): string | null {
  if (!book.filePath) return null;
  if (book.filePath.startsWith(`/api/files/books/${book.id}/`)) return book.filePath;

  const rawName = book.filePath.split("/").filter(Boolean).at(-1) ?? `${book.id}.pdf`;
  let fileName = rawName;
  try {
    fileName = decodeURIComponent(rawName);
  } catch {
    // Keep legacy names with malformed escapes readable.
  }
  return `/api/files/books/${book.id}/${encodeURIComponent(fileName)}`;
}

/** Resolves a database book record to its private/legacy path without touching the filesystem. */
export function resolveStoredBookPath(bookId: string, filePath: string | null): string | null {
  if (!filePath) return null;
  if (filePath.startsWith(`/api/files/books/${bookId}/`)) {
    let decoded = filePath;
    try { decoded = decodeURIComponent(filePath); } catch { /* keep raw */ }
    const extension = path.extname(decoded).toLowerCase();
    if (!extension) return null;
    return path.join(process.cwd(), "storage", "books", `${bookId}${extension}`);
  }
  if (filePath.startsWith("/uploads/")) {
    return path.join(process.cwd(), "public", "uploads", path.basename(filePath));
  }
  return null;
}
