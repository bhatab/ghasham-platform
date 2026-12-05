import { NextResponse } from "next/server";
import { getAdminCourseActor } from "@/lib/admin";
import prisma from "@/lib/prisma";

export async function GET(request: Request, { params }: { params: Promise<{ productId: string }> }) {
  const { productId } = await params;
  const product = await prisma.storeProduct.findUnique({ where: { id: productId }, select: { courseId: true, coverSource: true, coverData: true, coverMimeType: true, manualCoverData: true } });
  if (!product || !(await getAdminCourseActor(product.courseId, { permission: "COURSES_VIEW" }))) return new NextResponse(null, { status: 404 });
  const source = new URL(request.url).searchParams.get("source") === "manual" ? "MANUAL" : product.coverSource;
  const image = source === "MANUAL" ? product.manualCoverData : product.coverData;
  const mime = source === "MANUAL" ? "image/webp" : product.coverMimeType;
  if (!image || !mime) return NextResponse.redirect(new URL("/brand/store-course-fallback.svg", request.url), { headers: { "cache-control": "no-store" } });
  return new NextResponse(image, { headers: { "content-type": mime, "cache-control": "private, no-store", "x-content-type-options": "nosniff" } });
}
