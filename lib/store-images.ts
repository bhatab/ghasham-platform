export const STORE_IMAGE_MAX_BYTES = 2_000_000;

export type StoreImageMimeType = "image/png" | "image/jpeg" | "image/webp";

export function detectStoreImageMime(bytes: Uint8Array): StoreImageMimeType | null {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) return "image/png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return "image/webp";
  return null;
}

/** Assemble the eight fixed book-cover slots into a square storefront image. */
export async function composeStoreCover(covers: Uint8Array<ArrayBuffer>[]): Promise<Uint8Array<ArrayBuffer>> {
  if (covers.length !== 8) throw new Error("Eight book covers are required");
  const sharp = (await import("sharp")).default;
  const side = 1200;
  const positions = covers.map((_, index) => ({ left: 85 + (index % 4) * 258, top: 165 + Math.floor(index / 4) * 420 }));
  const backdrop = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200" viewBox="0 0 1200 1200"><defs><linearGradient id="bg" x2="1" y2="1"><stop stop-color="#082b58"/><stop offset="1" stop-color="#13629b"/></linearGradient><filter id="shadow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="12"/></filter></defs><rect width="1200" height="1200" fill="url(#bg)"/><circle cx="1050" cy="90" r="340" fill="#ffffff" opacity=".035"/><circle cx="80" cy="1150" r="360" fill="#ffffff" opacity=".035"/><path d="M85 121h1030M85 1058h1030" stroke="#ffffff" opacity=".35" stroke-width="2"/>${positions.map(({ left, top }) => `<rect x="${left + 11}" y="${top + 17}" width="234" height="366" rx="9" fill="#001b38" opacity=".65" filter="url(#shadow)"/><rect x="${left}" y="${top}" width="234" height="366" rx="7" fill="#f6f1e7"/><rect x="${left}" y="${top}" width="11" height="366" fill="#d7d0c4"/>`).join("")}</svg>`;
  const tiles: { input: Buffer; left: number; top: number }[] = [];
  for (const [index, cover] of covers.entries()) {
    const input = await sharp(Buffer.from(cover)).rotate().resize(213, 346, { fit: "cover" }).webp({ quality: 90 }).toBuffer();
    tiles.push({ input, left: positions[index].left + 13, top: positions[index].top + 10 });
  }
  try {
    const { readFile } = await import("node:fs/promises");
    const { join } = await import("node:path");
    const logo = await sharp(await readFile(join(process.cwd(), "public/brand/logo-icon-white.svg"))).resize(74, 74).png().toBuffer();
    tiles.push({ input: logo, left: 563, top: 24 });
  } catch { /* The collage remains usable if the optional brand asset is unavailable. */ }
  const output = await sharp(Buffer.from(backdrop)).resize(side, side).composite(tiles).webp({ quality: 88 }).toBuffer();
  return new Uint8Array(output);
}

export async function squareStoreImage(image: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const sharp = (await import("sharp")).default;
  const source = sharp(Buffer.from(image));
  const { dominant } = await source.stats();
  const output = await sharp(Buffer.from(image)).resize(1200, 1200, { fit: "contain", background: { r: dominant.r, g: dominant.g, b: dominant.b, alpha: 1 } }).webp({ quality: 88 }).toBuffer();
  return new Uint8Array(output);
}
