import { PDFDocument } from "pdf-lib";

export async function limitedSamplePdf(data: Uint8Array, pageLimit: number) {
  const source = await PDFDocument.load(data, { ignoreEncryption: true, updateMetadata: false });
  const output = await PDFDocument.create();
  const count = Math.min(10, Math.max(0, pageLimit), source.getPageCount());
  for (const page of await output.copyPages(source, Array.from({ length: count }, (_, i) => i))) output.addPage(page);
  return output.save({ useObjectStreams: true });
}

export function samplePdfResponse(bytes: Uint8Array) {
  return new Response(new Blob([new Uint8Array(bytes).buffer]), { headers: { "Content-Type": "application/pdf", "Content-Disposition": 'inline; filename="product-sample.pdf"', "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}
