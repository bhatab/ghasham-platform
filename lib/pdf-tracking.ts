import { Transform, type TransformCallback } from "stream";

import { PDFDict, PDFDocument, PDFHexString, PDFName, PDFString } from "pdf-lib";

export const PDF_TRACKING_PREFIX = "GHASHAM_META_V1:";
export const PAPER_PDF_TRACKING_PREFIX = "GHASHAM_PAPER_META_V1:";
export const PDF_TRACKING_SLOT_SIZE = 1024;
export const PDF_TRACKING_TEMPLATE_VERSION = 2;
const PAD = "~";
const PLACEHOLDER = PAD.repeat(PDF_TRACKING_SLOT_SIZE);
const LEGACY_TRACKING_SUBJECT = ["Personalized educational copy.", "Tracking details are stored in document metadata."].join(" ");

export type PdfTrackingPayload = {
  v: 1;
  downloadId: string;
  userId: string;
  phone: string;
  name: string;
  bookId: string;
};

export type PaperPdfTrackingPayload = {
  v: 1;
  documentType: "paper_test";
  downloadId: string;
  userId: string;
  phone: string;
  name: string;
  testId: string;
  testTitle: string;
  paperCode: number;
  courseId: string;
  courseCode: string;
  generatedAt: string;
};

function removeLegacyTrackingSubject(info: PDFDict) {
  const value = info.get(PDFName.of("Subject"));
  if (
    (value instanceof PDFString || value instanceof PDFHexString) &&
    value.decodeText() === LEGACY_TRACKING_SUBJECT
  ) {
    info.delete(PDFName.of("Subject"));
  }
}

function getInfoDictionary(pdf: PDFDocument) {
  const infoRef = pdf.context.trailerInfo.Info;
  if (!infoRef) throw new Error("PDF document info dictionary is unavailable");
  return pdf.context.lookup(infoRef, PDFDict);
}

export async function prepareTrackablePdfTemplate(
  input: Buffer,
  bookTitle: string,
): Promise<{ buffer: Buffer; metadataOffset: number; metadataSlotSize: number; version: number }> {
  const pdf = await PDFDocument.load(input, {
    updateMetadata: false,
    ignoreEncryption: true,
  });

  pdf.setTitle(bookTitle);
  pdf.setAuthor("Ghasham Educational Platform");
  pdf.setCreator("Ghasham Educational Platform");
  pdf.setProducer("Ghasham Educational Platform");

  const info = getInfoDictionary(pdf);
  removeLegacyTrackingSubject(info);
  info.set(PDFName.of("GhashamMeta"), PDFString.of(`${PDF_TRACKING_PREFIX}${PLACEHOLDER}`));

  const output = Buffer.from(
    await pdf.save({
      useObjectStreams: false,
      addDefaultPage: false,
      objectsPerTick: 50,
    }),
  );

  const marker = Buffer.from(`${PDF_TRACKING_PREFIX}${PLACEHOLDER}`, "ascii");
  const markerOffset = output.indexOf(marker);
  if (markerOffset < 0) {
    throw new Error("Could not create the PDF tracking metadata slot");
  }

  return {
    buffer: output,
    metadataOffset: markerOffset + Buffer.byteLength(PDF_TRACKING_PREFIX, "ascii"),
    metadataSlotSize: PDF_TRACKING_SLOT_SIZE,
    version: PDF_TRACKING_TEMPLATE_VERSION,
  };
}

export async function personalizePaperTestPdf(
  input: Buffer,
  payload: Omit<PaperPdfTrackingPayload, "v" | "documentType" | "generatedAt"> & { generatedAt?: string },
): Promise<Buffer> {
  const pdf = await PDFDocument.load(input, {
    updateMetadata: false,
    ignoreEncryption: true,
  });

  pdf.setTitle(payload.testTitle);
  pdf.setAuthor("Ghasham Educational Platform");
  pdf.setCreator("Ghasham Educational Platform");
  pdf.setProducer("Ghasham Educational Platform");

  const info = getInfoDictionary(pdf);
  removeLegacyTrackingSubject(info);

  const tracking: PaperPdfTrackingPayload = {
    v: 1,
    documentType: "paper_test",
    ...payload,
    generatedAt: payload.generatedAt ?? new Date().toISOString(),
  };
  const encoded = Buffer.from(JSON.stringify(tracking), "utf8").toString("base64url");
  info.set(PDFName.of("GhashamPaperMeta"), PDFString.of(`${PAPER_PDF_TRACKING_PREFIX}${encoded}`));

  return Buffer.from(
    await pdf.save({
      useObjectStreams: false,
      addDefaultPage: false,
      objectsPerTick: 50,
    }),
  );
}


function decodeInfoText(value: unknown): string | null {
  if (value instanceof PDFString || value instanceof PDFHexString) return value.decodeText();
  return null;
}

function parseBookTrackingText(text: string | null): PdfTrackingPayload | null {
  if (!text?.startsWith(PDF_TRACKING_PREFIX)) return null;
  const raw = text.slice(PDF_TRACKING_PREFIX.length);
  const encoded = raw.split(PAD, 1)[0]?.trim();
  if (!encoded || encoded.length < 8) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as Partial<PdfTrackingPayload>;
    if (
      parsed.v !== 1 ||
      typeof parsed.downloadId !== "string" ||
      typeof parsed.userId !== "string" ||
      typeof parsed.phone !== "string" ||
      typeof parsed.name !== "string" ||
      typeof parsed.bookId !== "string"
    ) return null;
    return parsed as PdfTrackingPayload;
  } catch {
    return null;
  }
}

function parsePaperTrackingText(text: string | null): PaperPdfTrackingPayload | null {
  if (!text?.startsWith(PAPER_PDF_TRACKING_PREFIX)) return null;
  const encoded = text.slice(PAPER_PDF_TRACKING_PREFIX.length).trim();
  if (!encoded) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as Partial<PaperPdfTrackingPayload>;
    if (
      parsed.v !== 1 ||
      parsed.documentType !== "paper_test" ||
      typeof parsed.downloadId !== "string" ||
      typeof parsed.userId !== "string" ||
      typeof parsed.phone !== "string" ||
      typeof parsed.name !== "string" ||
      typeof parsed.testId !== "string" ||
      typeof parsed.testTitle !== "string" ||
      typeof parsed.paperCode !== "number" ||
      typeof parsed.courseId !== "string" ||
      typeof parsed.courseCode !== "string" ||
      typeof parsed.generatedAt !== "string"
    ) return null;
    return parsed as PaperPdfTrackingPayload;
  } catch {
    return null;
  }
}

export type PlatformPdfTracking =
  | { kind: "book"; payload: PdfTrackingPayload; title: string | null }
  | { kind: "paper_test"; payload: PaperPdfTrackingPayload; title: string | null };

/** Reads custom platform metadata from a readable/decrypted PDF using the PDF info dictionary. */
export async function extractPlatformPdfTracking(input: Buffer): Promise<PlatformPdfTracking | null> {
  try {
    const pdf = await PDFDocument.load(input, { updateMetadata: false, ignoreEncryption: true });
    const infoRef = pdf.context.trailerInfo.Info;
    if (!infoRef) return null;
    const info = pdf.context.lookup(infoRef, PDFDict);
    const title = pdf.getTitle()?.trim() || null;

    const paper = parsePaperTrackingText(decodeInfoText(info.get(PDFName.of("GhashamPaperMeta"))));
    if (paper) return { kind: "paper_test", payload: paper, title };

    const book = parseBookTrackingText(decodeInfoText(info.get(PDFName.of("GhashamMeta"))));
    if (book) return { kind: "book", payload: book, title };

    return null;
  } catch {
    return null;
  }
}

export function encodePdfTrackingPayload(payload: Omit<PdfTrackingPayload, "v">, slotSize: number) {
  const encoded = Buffer.from(JSON.stringify({ v: 1, ...payload }), "utf8").toString("base64url");
  if (encoded.length > slotSize) throw new Error("PDF tracking metadata exceeds its reserved slot");
  return Buffer.from(encoded.padEnd(slotSize, PAD), "ascii");
}

export function extractPdfTrackingPayload(input: Buffer): PdfTrackingPayload | null {
  const prefix = Buffer.from(PDF_TRACKING_PREFIX, "ascii");
  const prefixOffset = input.indexOf(prefix);
  if (prefixOffset < 0) return null;

  const slotStart = prefixOffset + prefix.length;
  const raw = input
    .subarray(slotStart, Math.min(input.length, slotStart + PDF_TRACKING_SLOT_SIZE))
    .toString("ascii");
  const encoded = raw.split(PAD, 1)[0]?.trim();
  if (!encoded || encoded.length < 8) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as Partial<PdfTrackingPayload>;
    if (
      parsed.v !== 1 ||
      typeof parsed.downloadId !== "string" ||
      typeof parsed.userId !== "string" ||
      typeof parsed.phone !== "string" ||
      typeof parsed.name !== "string" ||
      typeof parsed.bookId !== "string"
    ) return null;
    return parsed as PdfTrackingPayload;
  } catch {
    return null;
  }
}

export function extractPaperPdfTrackingPayload(input: Buffer): PaperPdfTrackingPayload | null {
  const match = input
    .toString("latin1")
    .match(/GHASHAM_PAPER_META_V1:([A-Za-z0-9_-]+)/);
  const encoded = match?.[1];
  if (!encoded) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as Partial<PaperPdfTrackingPayload>;
    if (
      parsed.v !== 1 ||
      parsed.documentType !== "paper_test" ||
      typeof parsed.downloadId !== "string" ||
      typeof parsed.userId !== "string" ||
      typeof parsed.phone !== "string" ||
      typeof parsed.name !== "string" ||
      typeof parsed.testId !== "string" ||
      typeof parsed.testTitle !== "string" ||
      typeof parsed.paperCode !== "number" ||
      typeof parsed.courseId !== "string" ||
      typeof parsed.courseCode !== "string" ||
      typeof parsed.generatedAt !== "string"
    ) return null;
    return parsed as PaperPdfTrackingPayload;
  } catch {
    return null;
  }
}

class FixedRangePatchTransform extends Transform {
  private position = 0;
  private readonly offset: number;
  private readonly patch: Buffer;

  constructor(offset: number, patch: Buffer) {
    super();
    this.offset = offset;
    this.patch = patch;
  }

  _transform(chunk: Buffer, _encoding: BufferEncoding, callback: TransformCallback) {
    try {
      const output = Buffer.from(chunk);
      const chunkStart = this.position;
      const chunkEnd = chunkStart + output.length;
      const patchStart = this.offset;
      const patchEnd = this.offset + this.patch.length;
      const overlapStart = Math.max(chunkStart, patchStart);
      const overlapEnd = Math.min(chunkEnd, patchEnd);

      if (overlapStart < overlapEnd) {
        this.patch.copy(
          output,
          overlapStart - chunkStart,
          overlapStart - patchStart,
          overlapEnd - patchStart,
        );
      }

      this.position = chunkEnd;
      callback(null, output);
    } catch (error) {
      callback(error as Error);
    }
  }
}

export function extractLegacyPdfDownloadId(input: Buffer): string | null {
  const text = input.toString("latin1");
  const subjectMatch = text.match(/Download ID:\s*([A-Za-z0-9_-]{10,80})/);
  if (subjectMatch?.[1]) return subjectMatch[1];
  const keywordMatch = text.match(/download:([A-Za-z0-9_-]{10,80})/);
  return keywordMatch?.[1] ?? null;
}

export function createPdfMetadataPatchStream(offset: number, patch: Buffer) {
  return new FixedRangePatchTransform(offset, patch);
}
