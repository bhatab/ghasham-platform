import { NextResponse } from "next/server";

import prisma from "@/lib/prisma";
import { ensureRedisReady, redisClient } from "@/lib/redis";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await Promise.all([
      prisma.$queryRaw`SELECT 1`,
      ensureRedisReady().then(() => redisClient.ping()),
    ]);
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ ok: false }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
