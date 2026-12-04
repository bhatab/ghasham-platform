import { PDFDocument } from "pdf-lib";

export const MAX_PRESENTATION_BYTES = 20 * 1024 * 1024;

export type PresentationFileError = "FILE_REQUIRED" | "FILE_TOO_LARGE" | "INVALID_PDF";

export async function validatePresentationPdf(file: FormDataEntryValue | null): Promise<
  { ok: true; bytes: Uint8Array<ArrayBuffer>; fileName: string } | { ok: false; error: PresentationFileError }
> {
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "FILE_REQUIRED" };
  if (file.size > MAX_PRESENTATION_BYTES) return { ok: false, error: "FILE_TOO_LARGE" };
  if (!/\.pdf$/i.test(file.name) || (file.type && !["application/pdf", "application/octet-stream"].includes(file.type))) return { ok: false, error: "INVALID_PDF" };

  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (new TextDecoder().decode(bytes.subarray(0, 5)) !== "%PDF-") return { ok: false, error: "INVALID_PDF" };
    const pdf = await PDFDocument.load(bytes, { ignoreEncryption: false });
    if (pdf.getPageCount() < 1) return { ok: false, error: "INVALID_PDF" };
    const name = file.name.replace(/[\\/:*?"<>|\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/gi, "_").trim();
    return { ok: true, bytes, fileName: (name.slice(0, 251).replace(/\.pdf$/i, "") || "presentation") + ".pdf" };
  } catch {
    return { ok: false, error: "INVALID_PDF" };
  }
}
