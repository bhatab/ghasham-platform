import { NextResponse } from "next/server";

import prisma from "@/lib/prisma";

export async function GET(_: Request, { params }: { params: Promise<{ productId: string }> }) {
  const { productId } = await params;
  const now = new Date();
  const product = await prisma.storeProduct.findUnique({
    where: { id: productId },
    select: { coverData: true, coverMimeType: true, isPublished: true, unpublishAt: true },
  });
  if (!product?.isPublished || (product.unpublishAt && product.unpublishAt <= now) || !product.coverData || !product.coverMimeType) return new NextResponse(null, { status: 404 });
  return new NextResponse(product.coverData, {
    headers: {
      "content-type": product.coverMimeType,
      "cache-control": "public, max-age=3600, stale-while-revalidate=86400",
      "x-content-type-options": "nosniff",
    },
  });
}
