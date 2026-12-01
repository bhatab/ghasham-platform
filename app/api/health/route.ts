import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { statfs } from "node:fs/promises";

import prisma from "@/lib/prisma";
import { ensureRedisReady, redisClient } from "@/lib/redis";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const started = Date.now();
  const results = await Promise.allSettled([
    prisma.$queryRaw`SELECT 1`,
    ensureRedisReady().then(() => redisClient.ping()),
  ]);
  const ok = results.every((result) => result.status === "fulfilled");
  const token = process.env.CRON_SECRET;
  const supplied = request.headers.get("authorization")?.replace(/^Bearer /i, "") ?? "";
  const secret = token ? Buffer.from(token) : null;
  const candidate = Buffer.from(supplied);
  const authorized = Boolean(secret && secret.length === candidate.length && timingSafeEqual(secret, candidate));
  const headers = { "Cache-Control": "no-store" };
  if (!authorized) return NextResponse.json({ ok }, { status: ok ? 200 : 503, headers });

  let disk: { freeBytes: number; totalBytes: number } | null = null;
  try {
    const stats = await statfs(process.env.GHASHAM_HEALTH_STORAGE_PATH || "/data");
    disk = { freeBytes: stats.bavail * stats.bsize, totalBytes: stats.blocks * stats.bsize };
  } catch { /* A missing local volume must not hide the DB/Redis health result. */ }
  return NextResponse.json({
    ok,
    database: results[0].status === "fulfilled",
    redis: results[1].status === "fulfilled",
    latencyMs: Date.now() - started,
    disk,
  }, { status: ok ? 200 : 503, headers });
}
