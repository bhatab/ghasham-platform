import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import prisma from "@/lib/prisma";

export async function DELETE(_request: Request, { params }: { params: Promise<{ testId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { testId } = await params;

  const updated = await prisma.trainingTest.updateMany({
    where: { id: testId, userId: user.id, status: "active" },
    data: { status: "abandoned", lastActivityAt: new Date() },
  });
  if (!updated.count) return NextResponse.json({ error: "TEST_NOT_ACTIVE" }, { status: 404 });
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
