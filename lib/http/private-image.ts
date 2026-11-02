import "server-only";

type PrivateImage = {
  imageData: Uint8Array | null;
  imageMimeType: string | null;
  imageFileName?: string | null;
};

const IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "image/avif",
]);

/** Consistent response for private, authenticated question images. */
export function privateImageResponse(
  image: PrivateImage | null | undefined,
  defaultFileName?: string,
): Response {
  if (!image?.imageData || !image.imageMimeType) {
    return new Response(null, { status: 404 });
  }

  // Prevent stored HTML/SVG being served as same-origin executable content.
  if (!IMAGE_TYPES.has(image.imageMimeType.toLowerCase())) {
    return new Response(null, { status: 415 });
  }

  const headers = new Headers({
    "Content-Type": image.imageMimeType,
    "Cache-Control": "private, max-age=3600",
    "X-Content-Type-Options": "nosniff",
  });
  const fileName = image.imageFileName || defaultFileName;
  if (fileName) {
    headers.set("Content-Disposition", `inline; filename*=UTF-8''${encodeURIComponent(fileName)}`);
  }

  return new Response(new Uint8Array(image.imageData), { headers });
}
