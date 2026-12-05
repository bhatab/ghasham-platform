import { limitedSamplePdf, samplePdfResponse } from "@/lib/store-pdf-samples";
import prisma from "@/lib/prisma";

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ sampleId: string }> }) {
  const { sampleId } = await params;
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(sampleId)) return new Response(null, { status: 404 });
  const sample = await prisma.storePdfSample.findFirst({ where: { id: sampleId, isVisible: true, product: { isPublished: true, OR: [{ unpublishAt: null }, { unpublishAt: { gt: new Date() } }], course: { isActive: true } } }, select: { pageLimit: true, previewData: true } });
  if (!sample?.previewData) return new Response(null, { status: 404 });
  try {
    return samplePdfResponse(await limitedSamplePdf(sample.previewData, sample.pageLimit));
  } catch {
    return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
}
