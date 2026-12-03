import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ universityId: string }> }) {
  const { universityId } = await params;
  const university = await prisma.weightedUniversity.findUnique({ where: { id: universityId }, select: { logoData: true, logoMimeType: true } });
  if (!university?.logoData || !university.logoMimeType || !["image/png", "image/jpeg", "image/webp"].includes(university.logoMimeType)) {
    return new NextResponse(null, { status: 404, headers: { "Cache-Control": "public, max-age=60" } });
  }
  return new NextResponse(university.logoData, {
    status: 200,
    headers: { "Content-Type": university.logoMimeType, "Content-Length": String(university.logoData.byteLength), "Cache-Control": "public, max-age=86400", "X-Content-Type-Options": "nosniff" },
  });
}
