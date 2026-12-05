import { NextResponse } from "next/server";
import { getAdminCourseActor } from "@/lib/admin";
import prisma from "@/lib/prisma";

export async function GET(_request: Request, { params }: { params: Promise<{ sampleId: string }> }) {
  const { sampleId } = await params;
  const legacy = await prisma.storeProductCoverReview.findUnique({ where: { id: sampleId }, select: { imageData: true, imageMimeType: true, product: { select: { courseId: true } } } });
  if (!legacy?.imageData || !legacy.imageMimeType || !(await getAdminCourseActor(legacy.product.courseId, { permission: "COURSES_VIEW" }))) return new NextResponse(null, { status: 404 });
  return new NextResponse(legacy.imageData, { headers: { "content-type": legacy.imageMimeType, "cache-control": "private, no-store", "x-content-type-options": "nosniff" } });
}
