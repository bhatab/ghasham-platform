import { deflateSync } from "node:zlib";

// Generate a small, genuine RGB PNG containing a varying bar diagram. No SVG
// or remote dependencies: private image endpoints explicitly block SVG.
function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) {
    c ^= b;
    for (let i = 0; i < 8; i++) c = (c & 1) ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  }
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(name, data) {
  const label = Buffer.from(name, "ascii");
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(Buffer.concat([label, data])));
  return Buffer.concat([length, label, data, checksum]);
}
export function diagramPng(first, second) {
  const width = 180, height = 92;
  const pixels = Buffer.alloc(height * (1 + width * 3));
  for (let y = 0; y < height; y++) {
    const start = y * (1 + width * 3);
    for (let x = 0; x < width; x++) {
      const left = x >= 20 && x < 75 && y >= (80 - first) && y < 80;
      const right = x >= 100 && x < 155 && y >= (80 - second) && y < 80;
      const pos = start + 1 + x * 3;
      const color = left ? [44, 128, 223] : right ? [248, 160, 57] : [252, 252, 252];
      pixels[pos] = color[0]; pixels[pos + 1] = color[1]; pixels[pos + 2] = color[2];
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"), chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(pixels)), chunk("IEND", Buffer.alloc(0)),
  ]);
}
