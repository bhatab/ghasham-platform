import { NextResponse } from "next/server";
import { getAdminCourseActor } from "@/lib/admin";
import prisma from "@/lib/prisma";

export async function GET(_request: Request, { params }: { params: Promise<{ productId: string; subject: string; kind: string }> }) {
  const { productId, subject, kind } = await params;
  if (!["math", "physics", "chemistry", "biology"].includes(subject) || !["FOUNDATION", "COLLECTIONS"].includes(kind)) return new NextResponse(null, { status: 404 });
  const product = await prisma.storeProduct.findUnique({ where: { id: productId }, select: { courseId: true } });
  if (!product || !(await getAdminCourseActor(product.courseId, { permission: "COURSES_VIEW" }))) return new NextResponse(null, { status: 404 });
  const slot = await prisma.storeProductCoverSlot.findUnique({ where: { productId_subject_kind: { productId, subject: subject as "math", kind: kind as "FOUNDATION" } }, select: { imageData: true, imageMimeType: true } });
  if (!slot?.imageData || !slot.imageMimeType) return new NextResponse(null, { status: 404 });
  return new NextResponse(slot.imageData, { headers: { "content-type": slot.imageMimeType, "cache-control": "private, no-store", "x-content-type-options": "nosniff" } });
}
