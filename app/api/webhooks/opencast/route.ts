import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

import prisma from "@/lib/prisma";

type WorkflowNotice = { eventId?: unknown; status?: unknown; durationSeconds?: unknown; streamingFlavor?: unknown };

function authorized(request: Request, secret: string) {
  const supplied = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const left = Buffer.from(supplied);
  const right = Buffer.from(secret);
  return left.length === right.length && timingSafeEqual(left, right);
}

export async function POST(request: Request) {
  const secret = process.env.OPENCAST_WEBHOOK_SECRET;
  if (!secret || !authorized(request, secret)) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > 16_384) return NextResponse.json({ error: "PAYLOAD_TOO_LARGE" }, { status: 413 });

  let body: WorkflowNotice;
  try {
    if (!request.body) return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
    const reader = request.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > 16_384) {
        await reader.cancel();
        return NextResponse.json({ error: "PAYLOAD_TOO_LARGE" }, { status: 413 });
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    body = JSON.parse(new TextDecoder().decode(bytes)) as WorkflowNotice;
  } catch { return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 }); }
  const eventId = typeof body.eventId === "string" ? body.eventId.trim() : "";
  const rawStatus = typeof body.status === "string" ? body.status.toLowerCase() : "";
  const status = rawStatus === "running" || rawStatus === "processing" ? "processing"
    : rawStatus === "failed" || rawStatus === "error" ? "failed"
      : rawStatus === "succeeded" || rawStatus === "finished" || rawStatus === "processed" ? "waiting_approval" : null;
  const durationSeconds = typeof body.durationSeconds === "number" && Number.isFinite(body.durationSeconds) && body.durationSeconds > 0 && body.durationSeconds <= 86_400
    ? body.durationSeconds : null;
  const streamingFlavor = typeof body.streamingFlavor === "string" && /^[a-zA-Z0-9_+./-]{1,120}$/.test(body.streamingFlavor)
    ? body.streamingFlavor : null;
  if (!eventId || eventId.length > 191 || !status) return NextResponse.json({ error: "INVALID_NOTICE" }, { status: 400 });

  const allowedPreviousStatuses = status === "processing" ? ["uploaded", "processing"]
    : status === "failed" ? ["uploaded", "processing", "failed"]
      : ["uploaded", "processing", "waiting_approval"];
  const update = await prisma.lessonVideo.updateMany({
    where: { provider: "opencast", opencastEventId: eventId, status: { in: allowedPreviousStatuses } },
    data: {
      status,
      ...(durationSeconds ? { durationSeconds } : {}),
      ...(streamingFlavor ? { streamingFlavor } : {}),
      ...(status === "waiting_approval" ? { processedAt: new Date() } : {}),
    },
  });
  if (!update.count) {
    const exists = await prisma.lessonVideo.count({ where: { provider: "opencast", opencastEventId: eventId } });
    if (!exists) return NextResponse.json({ error: "VIDEO_NOT_FOUND" }, { status: 404 });
  }
  return NextResponse.json({ ok: true, status, changed: update.count > 0 }, { headers: { "Cache-Control": "no-store" } });
}
