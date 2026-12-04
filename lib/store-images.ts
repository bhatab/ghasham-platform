export const STORE_IMAGE_MAX_BYTES = 2_000_000;

export type StoreImageMimeType = "image/png" | "image/jpeg" | "image/webp";

export function detectStoreImageMime(bytes: Uint8Array): StoreImageMimeType | null {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) return "image/png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return "image/webp";
  return null;
}

/** Assemble a square product image only after every uploaded book has a cover. */
export async function composeStoreCover(covers: Uint8Array<ArrayBuffer>[]): Promise<Uint8Array<ArrayBuffer>> {
  const sharp = (await import("sharp")).default;
  const side = 1200;
  const columns = Math.ceil(Math.sqrt(covers.length));
  const rows = Math.ceil(covers.length / columns);
  const tiles = [];
  for (const [index, cover] of covers.entries()) {
    const left = Math.floor(index % columns * side / columns);
    const top = Math.floor(Math.floor(index / columns) * side / rows);
    const right = Math.floor((index % columns + 1) * side / columns);
    const bottom = Math.floor((Math.floor(index / columns) + 1) * side / rows);
    const input = await sharp(Buffer.from(cover)).resize(right - left, bottom - top, { fit: "cover" }).toBuffer();
    tiles.push({ input, left, top });
  }
  const output = await sharp({ create: { width: side, height: side, channels: 3, background: "#0b4388" } }).composite(tiles).webp({ quality: 88 }).toBuffer();
  return new Uint8Array(output);
}

export async function squareStoreImage(image: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const sharp = (await import("sharp")).default;
  const source = sharp(Buffer.from(image));
  const { dominant } = await source.stats();
  const output = await sharp(Buffer.from(image)).resize(1200, 1200, { fit: "contain", background: { r: dominant.r, g: dominant.g, b: dominant.b, alpha: 1 } }).webp({ quality: 88 }).toBuffer();
  return new Uint8Array(output);
}
