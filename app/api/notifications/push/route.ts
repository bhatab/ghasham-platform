import { getCurrentUser } from "@/lib/auth";
import { getVapidPublicKey, hashPushEndpoint } from "@/lib/web-push";
import prisma from "@/lib/prisma";

export async function GET() {
  if (!(await getCurrentUser())) return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });
  return Response.json({ publicKey: await getVapidPublicKey() }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const data: unknown = await request.json().catch(() => null);
  if (!data || typeof data !== "object") return Response.json({ error: "INVALID" }, { status: 400 });
  const { endpoint, keys } = data as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  if (typeof endpoint !== "string" || !endpoint.startsWith("https://") || endpoint.length > 3000 || typeof keys?.p256dh !== "string" || typeof keys.auth !== "string") return Response.json({ error: "INVALID" }, { status: 400 });
  await prisma.pushSubscription.upsert({ where: { endpointHash: hashPushEndpoint(endpoint) }, create: { userId: user.id, endpointHash: hashPushEndpoint(endpoint), endpoint, p256dh: keys.p256dh, auth: keys.auth }, update: { userId: user.id, endpoint, p256dh: keys.p256dh, auth: keys.auth } });
  return Response.json({ ok: true });
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const data: unknown = await request.json().catch(() => null);
  const endpoint = data && typeof data === "object" && "endpoint" in data && typeof data.endpoint === "string" ? data.endpoint : "";
  if (!endpoint) return Response.json({ error: "INVALID" }, { status: 400 });
  await prisma.pushSubscription.deleteMany({ where: { userId: user.id, endpointHash: hashPushEndpoint(endpoint) } });
  return Response.json({ ok: true });
}
