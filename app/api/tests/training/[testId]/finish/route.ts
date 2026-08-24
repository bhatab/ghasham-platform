import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { finalizeTrainingTest } from "@/lib/training-tests";

export async function POST(_request: Request, { params }: { params: Promise<{ testId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { testId } = await params;

  const owned = await prisma.trainingTest.findFirst({
    where: { id: testId, userId: user.id },
    select: { id: true, status: true },
  });
  if (!owned) return NextResponse.json({ error: "TEST_NOT_FOUND" }, { status: 404 });
  if (owned.status === "abandoned") return NextResponse.json({ error: "TEST_NOT_ACTIVE" }, { status: 409 });

  const completed = await finalizeTrainingTest({ testId, userId: user.id, force: true });
  if (!completed) return NextResponse.json({ error: "TEST_NOT_ACTIVE" }, { status: 409 });

  return NextResponse.json({ test: completed }, { headers: { "Cache-Control": "no-store" } });
}
