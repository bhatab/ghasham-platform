import prisma from "@/lib/prisma";

export async function GET(_request: Request, { params }: { params: Promise<{ sampleId: string }> }) {
  const { sampleId } = await params;
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(sampleId)) return new Response(null, { status: 404 });
  const sample = await prisma.storeProductSample.findFirst({ where: { id: sampleId, product: { isPublished: true, OR: [{ unpublishAt: null }, { unpublishAt: { gt: new Date() } }], course: { isActive: true } } }, select: { coverData: true, coverMimeType: true } });
  if (!sample?.coverData || !["image/png", "image/jpeg", "image/webp"].includes(sample.coverMimeType ?? "")) return new Response(null, { status: 404 });
  return new Response(new Blob([new Uint8Array(sample.coverData).buffer]), { headers: { "Content-Type": sample.coverMimeType!, "Cache-Control": "public, max-age=3600, s-maxage=3600", "X-Content-Type-Options": "nosniff" } });
}
