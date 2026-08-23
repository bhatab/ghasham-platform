/** Builds the authenticated download URL for both current and legacy records. */
export function getProtectedBookUrl(book: { id: string; filePath: string }): string {
  if (book.filePath.startsWith(`/api/files/books/${book.id}/`)) {
    return book.filePath;
  }

  const rawName = book.filePath.split("/").filter(Boolean).at(-1) ?? `${book.id}.pdf`;
  let fileName = rawName;
  try {
    fileName = decodeURIComponent(rawName);
  } catch {
    // Keep the stored name when legacy data contains malformed URL escapes.
  }
  return `/api/files/books/${book.id}/${encodeURIComponent(fileName)}`;
}
