import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { apiError, parseJsonBody } from "@/lib/http/api";
import { renameTrainingTestSchema } from "@/features/test-prep/schemas/api";
import { testMutationRateLimit } from "@/lib/ratelimit";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ testId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return apiError("UNAUTHORIZED", 401);
  const { testId } = await params;

  const rateLimit = await testMutationRateLimit.limit(`${user.id}:test:${testId}`);
  if (!rateLimit.success) return apiError("RATE_LIMITED", 429);
  const parsedBody = await parseJsonBody(request, renameTrainingTestSchema);
  if (!parsedBody.ok) return parsedBody.response;
  const title = parsedBody.data.title.replace(/\s+/g, " ");

  const test = await prisma.trainingTest.findFirst({
    where: { id: testId, userId: user.id },
    select: { id: true, deliveryMode: true },
  });
  if (!test) return apiError("TEST_NOT_FOUND", 404);
  if (test.deliveryMode !== "electronic") return apiError("PAPER_RENAME_NOT_ALLOWED", 422);

  await prisma.trainingTest.update({ where: { id: test.id }, data: { title, lastActivityAt: new Date() } });
  return NextResponse.json({ ok: true, title }, { headers: { "Cache-Control": "no-store" } });
}

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ testId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return apiError("UNAUTHORIZED", 401);
  const { testId } = await params;
  const rateLimit = await testMutationRateLimit.limit(`${user.id}:delete:${testId}`);
  if (!rateLimit.success) return apiError("RATE_LIMITED", 429);

  const deleted = await prisma.trainingTest.deleteMany({ where: { id: testId, userId: user.id } });
  if (!deleted.count) return apiError("TEST_NOT_FOUND", 404);
  return NextResponse.json({ ok: true, deleted: true }, { headers: { "Cache-Control": "no-store" } });
}
