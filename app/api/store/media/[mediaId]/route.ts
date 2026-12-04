import { NextResponse } from "next/server";

import prisma from "@/lib/prisma";
import { getAdminActor } from "@/lib/admin";

export async function GET(_: Request, { params }: { params: Promise<{ mediaId: string }> }) {
  const { mediaId } = await params;
  const media = await prisma.storeProductMedia.findUnique({
    where: { id: mediaId },
    select: { imageData: true, imageMimeType: true, isVisible: true },
  });
  if (!media?.imageData || !media.imageMimeType || (!media.isVisible && !(await getAdminActor({ isRootAdmin: true })))) return new NextResponse(null, { status: 404 });
  return new NextResponse(media.imageData, {
    headers: {
      "content-type": media.imageMimeType,
      "cache-control": media.isVisible ? "public, max-age=3600, stale-while-revalidate=86400" : "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
