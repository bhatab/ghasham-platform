import sharp from "sharp";
import { detectStoreImageMime } from "./store-images.ts";

export async function readStoreCoverImage(value: FormDataEntryValue | null, maxBytes: number, square: boolean) {
  if (!(value instanceof File) || !value.size) return { error: "missingFile" as const };
  if (value.size > maxBytes) return { error: "tooLarge" as const };
  const bytes = new Uint8Array(await value.arrayBuffer());
  const mimeType = detectStoreImageMime(bytes);
  if (!mimeType || (value.type && value.type !== mimeType)) return { error: "invalidImage" as const };
  try {
    const metadata = await sharp(Buffer.from(bytes), { limitInputPixels: 25_000_000 }).metadata();
    if (!metadata.width || !metadata.height || metadata.pages && metadata.pages > 1) return { error: "invalidImage" as const };
    if (square && metadata.width !== metadata.height) return { error: "notSquare" as const };
    if (square && metadata.width < 1200) return { error: "tooSmall" as const };
    if (!square && (metadata.width < 200 || metadata.height < 200)) return { error: "tooSmall" as const };
    const normalized = square ? new Uint8Array(await sharp(Buffer.from(bytes)).resize(1200, 1200).webp({ quality: 90 }).toBuffer()) : bytes;
    return { bytes: normalized, mimeType: square ? "image/webp" as const : mimeType, fileName: value.name.replace(/[\\/\0-\x1f\x7f]/g, "_").slice(0, 255) };
  } catch { return { error: "invalidImage" as const }; }
}
