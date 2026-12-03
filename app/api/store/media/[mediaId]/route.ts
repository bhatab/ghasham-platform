import { NextResponse } from "next/server";

import prisma from "@/lib/prisma";

export async function GET(_: Request, { params }: { params: Promise<{ mediaId: string }> }) {
  const { mediaId } = await params;
  const media = await prisma.storeProductMedia.findUnique({
    where: { id: mediaId },
    select: { imageData: true, imageMimeType: true, isVisible: true, product: { select: { isPublished: true } } },
  });
  if (!media?.isVisible || !media.product.isPublished) return new NextResponse(null, { status: 404 });
  return new NextResponse(media.imageData, {
    headers: {
      "content-type": media.imageMimeType,
      "cache-control": "public, max-age=3600, stale-while-revalidate=86400",
      "x-content-type-options": "nosniff",
    },
  });
}
