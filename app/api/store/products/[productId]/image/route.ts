import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";

export async function GET(request: Request, { params }: { params: Promise<{ productId: string }> }) {
  const { productId } = await params;
  const product = await prisma.storeProduct.findUnique({ where: { id: productId }, select: { coverSource: true, coverData: true, coverMimeType: true, manualCoverData: true, isPublished: true, unpublishAt: true, course: { select: { isActive: true } } } });
  if (!product?.isPublished || !product.course.isActive || (product.unpublishAt && product.unpublishAt <= new Date())) return new NextResponse(null, { status: 404 });
  const image = product.coverSource === "MANUAL" ? product.manualCoverData : product.coverData;
  const mime = product.coverSource === "MANUAL" ? "image/webp" : product.coverMimeType;
  if (!image || !mime) return NextResponse.redirect(new URL("/brand/store-course-fallback.svg", request.url), { headers: { "cache-control": "no-store" } });
  return new NextResponse(image, { headers: { "content-type": mime, "cache-control": "private, no-store", "x-content-type-options": "nosniff" } });
}
