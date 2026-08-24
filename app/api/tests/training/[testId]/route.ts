import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import prisma from "@/lib/prisma";

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ testId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return jsonError("UNAUTHORIZED", 401);
  const { testId } = await params;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonError("INVALID_JSON", 400);
  }

  const title = typeof body.title === "string" ? body.title.trim().replace(/\s+/g, " ").slice(0, 180) : "";
  if (!title) return jsonError("INVALID_TITLE", 422);

  const test = await prisma.trainingTest.findFirst({
    where: { id: testId, userId: user.id },
    select: { id: true, deliveryMode: true },
  });
  if (!test) return jsonError("TEST_NOT_FOUND", 404);
  if (test.deliveryMode !== "electronic") return jsonError("PAPER_RENAME_NOT_ALLOWED", 422);

  await prisma.trainingTest.update({ where: { id: test.id }, data: { title, lastActivityAt: new Date() } });
  return NextResponse.json({ ok: true, title }, { headers: { "Cache-Control": "no-store" } });
}

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ testId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return jsonError("UNAUTHORIZED", 401);
  const { testId } = await params;

  const deleted = await prisma.trainingTest.deleteMany({ where: { id: testId, userId: user.id } });
  if (!deleted.count) return jsonError("TEST_NOT_FOUND", 404);
  return NextResponse.json({ ok: true, deleted: true }, { headers: { "Cache-Control": "no-store" } });
}
