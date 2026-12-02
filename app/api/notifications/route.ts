import { getCurrentUser } from "@/lib/auth";
import prisma from "@/lib/prisma";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });
  // Count mode is used by the persistent header and avoids transferring notification bodies.
  if (new URL(request.url).searchParams.has("count")) {
    const unreadCount = await prisma.notificationRecipient.count({ where: { userId: user.id, readAt: null } });
    return Response.json({ unreadCount }, { headers: { "Cache-Control": "no-store" } });
  }
  const rows = await prisma.notificationRecipient.findMany({ where: { userId: user.id }, orderBy: { notification: { scheduledAt: "desc" } }, take: 100, select: { id: true, readAt: true, notification: { select: { titleAr: true, titleEn: true, bodyAr: true, bodyEn: true, scheduledAt: true } } } });
  const english = user.preferredLocale === "en";
  return Response.json({ notifications: rows.map((row) => ({ id: row.id, read: Boolean(row.readAt), title: english ? row.notification.titleEn : row.notification.titleAr, body: english ? row.notification.bodyEn : row.notification.bodyAr, createdAt: row.notification.scheduledAt })) });
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const payload: unknown = await request.json().catch(() => null);
  const id = payload && typeof payload === "object" && "id" in payload && typeof payload.id === "string" ? payload.id : "";
  if (!id) return Response.json({ error: "INVALID" }, { status: 400 });
  await prisma.notificationRecipient.updateMany({ where: { id, userId: user.id }, data: { readAt: new Date() } });
  return Response.json({ ok: true });
}
