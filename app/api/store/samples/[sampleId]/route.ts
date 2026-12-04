import { readFile } from "node:fs/promises";
import { PDFDocument } from "pdf-lib";
import prisma from "@/lib/prisma";
import { resolveStoredBookPath } from "@/lib/book-files";

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ sampleId: string }> }) {
  const { sampleId } = await params;
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(sampleId)) return new Response(null, { status: 404 });
  const sample = await prisma.storeProductSample.findFirst({ where: { id: sampleId, product: { isPublished: true, OR: [{ unpublishAt: null }, { unpublishAt: { gt: new Date() } }], course: { isActive: true } }, book: { isVisible: true } }, select: { pageLimit: true, book: { select: { id: true, filePath: true } } } });
  const filePath = sample ? resolveStoredBookPath(sample.book.id, sample.book.filePath) : null;
  if (!sample || !filePath) return new Response(null, { status: 404 });
  try {
    const source = await PDFDocument.load(await readFile(filePath), { ignoreEncryption: true, updateMetadata: false });
    const output = await PDFDocument.create();
    const count = Math.min(10, sample.pageLimit, source.getPageCount());
    for (const page of await output.copyPages(source, Array.from({ length: count }, (_, i) => i))) output.addPage(page);
    const bytes = await output.save({ useObjectStreams: true });
    return new Response(new Blob([new Uint8Array(bytes).buffer]), { headers: { "Content-Type": "application/pdf", "Content-Disposition": 'inline; filename="book-sample.pdf"', "Cache-Control": "public, max-age=3600, s-maxage=3600", "X-Content-Type-Options": "nosniff" } });
  } catch {
    return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
}
