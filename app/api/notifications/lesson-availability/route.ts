import { getCurrentUser } from "@/lib/auth";
import prisma from "@/lib/prisma";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const body: unknown = await request.json().catch(() => null);
  const lessonId = body && typeof body === "object" && "lessonId" in body && typeof body.lessonId === "string" ? body.lessonId : "";
  if (!lessonId) return Response.json({ error: "INVALID" }, { status: 400 });
  const lesson = await prisma.lesson.findUnique({ where: { id: lessonId }, select: { id: true, videos: { where: { status: "ready" }, select: { id: true }, take: 1 } } });
  if (!lesson) return Response.json({ error: "NOT_FOUND" }, { status: 404 });
  if (lesson.videos.length) return Response.json({ error: "ALREADY_AVAILABLE" }, { status: 409 });
  await prisma.lessonAvailabilitySubscription.upsert({ where: { userId_lessonId: { userId: user.id, lessonId } }, create: { userId: user.id, lessonId }, update: { notifiedAt: null } });
  return Response.json({ ok: true });
}
