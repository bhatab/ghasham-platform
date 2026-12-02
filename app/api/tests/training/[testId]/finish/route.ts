import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { finalizeTrainingTest } from "@/lib/training-tests";
import { testMutationRateLimit } from "@/lib/ratelimit";
import { addTestMistakesToAutomaticBox } from "@/lib/automatic-error-box";

export async function POST(_request: Request, { params }: { params: Promise<{ testId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { testId } = await params;
  const rateLimit = await testMutationRateLimit.limit(`${user.id}:finish:${testId}`);
  if (!rateLimit.success) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });

  const owned = await prisma.trainingTest.findFirst({
    where: { id: testId, userId: user.id },
    select: { id: true, status: true, generationMode: true, deliveryMode: true },
  });
  if (!owned) return NextResponse.json({ error: "TEST_NOT_FOUND" }, { status: 404 });
  if (owned.generationMode === "mock" && owned.deliveryMode === "electronic" && owned.status === "active") {
    return NextResponse.json({ error: "MOCK_SECTION_FLOW_REQUIRED" }, { status: 409 });
  }

  const completed = await finalizeTrainingTest({ testId, userId: user.id, force: true });
  if (!completed) return NextResponse.json({ error: "TEST_NOT_ACTIVE" }, { status: 409 });
  await addTestMistakesToAutomaticBox(user.id, testId);

  return NextResponse.json({ test: completed }, { headers: { "Cache-Control": "no-store" } });
}
