import { getAdminCourseActor } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { limitedSamplePdf, samplePdfResponse } from "@/lib/store-pdf-samples";

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ sampleId: string }> }) {
  const { sampleId } = await params;
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(sampleId)) return new Response(null, { status: 404 });
  const sample = await prisma.storePdfSample.findUnique({ where: { id: sampleId }, select: { previewData: true, pageLimit: true, product: { select: { courseId: true } } } });
  if (!sample || !(await getAdminCourseActor(sample.product.courseId, { permission: "COURSES_VIEW" }))) return new Response(null, { status: 404 });
  try { return samplePdfResponse(await limitedSamplePdf(sample.previewData, sample.pageLimit)); }
  catch { return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } }); }
}
