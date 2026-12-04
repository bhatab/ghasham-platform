import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

import type { BookSubject } from "@/app/generated/prisma/enums";
import { hasTeacherScope } from "@/lib/teacher-access";
import prisma from "@/lib/prisma";

const subjects = new Set<BookSubject>(["math", "physics", "chemistry", "biology"]);

export async function POST(request: Request) {
  const configured = process.env.HLS_GATEWAY_SECRET;
  const supplied = request.headers.get("x-hls-gateway-secret") ?? "";
  const suppliedBytes = Buffer.from(supplied);
  const configuredBytes = Buffer.from(configured ?? "");
  if (!configured || configured.length < 32 || suppliedBytes.length !== configuredBytes.length || !timingSafeEqual(suppliedBytes, configuredBytes)) {
    return new NextResponse(null, { status: 403 });
  }
  const data: unknown = await request.json().catch(() => null);
  if (!data || typeof data !== "object") return new NextResponse(null, { status: 400 });
  const { userId, courseId, subject, videoId } = data as Record<string, unknown>;
  if (typeof userId !== "string" || userId.length > 64 || typeof courseId !== "string" || courseId.length > 64 || typeof videoId !== "string" || videoId.length > 64 || !subjects.has(subject as BookSubject)) {
    return new NextResponse(null, { status: 400 });
  }
  const [user, video] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { phone: true, isActive: true, deletionScheduledFor: true } }),
    prisma.lessonVideo.findFirst({
      where: { id: videoId, provider: "opencast", status: "ready", approvedAt: { not: null }, opencastEventId: { not: null }, lesson: { isVisibleInVideos: true, section: { curriculum: { courseId, subject: subject as BookSubject, course: { isActive: true } } } } },
      select: { id: true },
    }),
  ]);
  if (!user?.isActive || user.deletionScheduledFor || !video) return new NextResponse(null, { status: 403 });
  const banned = await prisma.bannedUsers.findUnique({ where: { phone: user.phone }, select: { id: true } });
  if (banned || !await hasTeacherScope(user.phone, courseId, subject as BookSubject)) return new NextResponse(null, { status: 403 });
  return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
