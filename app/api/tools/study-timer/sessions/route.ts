import { getCurrentUser } from "@/lib/auth";
import prisma from "@/lib/prisma";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const since = new Date();
  since.setHours(0, 0, 0, 0);
  since.setDate(since.getDate() - 6);
  const rows = await prisma.studySession.findMany({
    where: { userId: user.id, completedAt: { gte: since } },
    select: { focusMinutes: true },
  });
  return Response.json({ minutes: rows.reduce((sum, row) => sum + row.focusMinutes, 0), rounds: rows.length, trees: rows.length });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return Response.json({ error: "INVALID" }, { status: 400 });
  const { sessionKey, focusMinutes } = body as Record<string, unknown>;
  if (typeof sessionKey !== "string" || !/^[\w-]{12,64}$/.test(sessionKey) || !Number.isInteger(focusMinutes) || Number(focusMinutes) < 1 || Number(focusMinutes) > 180) {
    return Response.json({ error: "INVALID" }, { status: 400 });
  }
  await prisma.studySession.upsert({
    where: { userId_sessionKey: { userId: user.id, sessionKey } },
    create: { userId: user.id, sessionKey, focusMinutes: Number(focusMinutes), dayKey: new Date().toISOString().slice(0, 10) },
    update: {},
  });
  return Response.json({ ok: true });
}
