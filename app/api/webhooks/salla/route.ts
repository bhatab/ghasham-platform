import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { normalizePhoneE164 } from "@/lib/utils";
import { logEvent } from "@/lib/logger";
import crypto from "crypto";
import { encrypt } from "@/lib/crypto";
import { redisClient } from "@/lib/redis";
import { webhookRateLimit } from "@/lib/ratelimit";
import { readClientIp } from "@/lib/security/client-ip";
import { sallaWebhookSchema } from "@/features/integrations/salla/webhook-schema";

export async function POST(request: Request) {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > 1_048_576) {
    return NextResponse.json({ success: false, error: "Payload too large" }, { status: 413 });
  }

  const ip = readClientIp(request.headers, "unknown") ?? "unknown";
  const rateLimit = await webhookRateLimit.limit(ip);
  if (!rateLimit.success) {
    return NextResponse.json({ success: false, error: "Rate limited" }, { status: 429 });
  }

  try {
    const sallaSignature = request.headers.get("x-salla-signature");
    const webhookSecret = process.env.WEBHOOK_SECRET_SALLA;

    const rawBody = await request.text();

    if (!sallaSignature || !webhookSecret) {
      return NextResponse.json(
        { success: false, error: "Unauthorized: Missing signature or secret" },
        { status: 401 },
      );
    }

    const computedSignature = crypto
      .createHmac("sha256", webhookSecret)
      .update(rawBody)
      .digest("hex");

    const signatureMatches =
      sallaSignature.length === computedSignature.length &&
      crypto.timingSafeEqual(
        Buffer.from(sallaSignature),
        Buffer.from(computedSignature),
      );

    if (!signatureMatches) {
      return NextResponse.json(
        { success: false, error: "Unauthorized: Invalid signature" },
        { status: 401 },
      );
    }

    let rawPayload: unknown;
    try {
      rawPayload = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ success: false, error: "Bad Request: Invalid JSON" }, { status: 400 });
    }
    const parsedPayload = sallaWebhookSchema.safeParse(rawPayload);
    if (!parsedPayload.success) {
      return NextResponse.json({ success: false, error: "Bad Request: Invalid payload" }, { status: 400 });
    }
    const { event, data } = parsedPayload.data;

    if (event === "app.store.authorize") {
      const { access_token, refresh_token, expires } = data;
      if (!access_token || !refresh_token || !expires) {
        return NextResponse.json({ success: false, error: "Bad Request" }, { status: 400 });
      }
      const encryptedAccessToken = encrypt(access_token);
      const encryptedRefreshToken = encrypt(refresh_token);
      if (!encryptedAccessToken || !encryptedRefreshToken) {
        return NextResponse.json({ success: false, error: "Encryption failed" }, { status: 500 });
      }
      const expiresAt = new Date(expires * 1000);
      const currentConnection = await prisma.apiTokens.findUnique({ where: { service: "salla" }, select: { id: true } });
      const serviceKey = currentConnection ? "salla_pending" : "salla";

      await prisma.apiTokens.upsert({
        where: { service: serviceKey },
        update: {
          accessToken: encryptedAccessToken,
          refreshToken: encryptedRefreshToken,
          expiresAt,
        },
        create: {
          service: serviceKey,
          accessToken: encryptedAccessToken,
          refreshToken: encryptedRefreshToken,
          expiresAt,
        },
      });

      if (serviceKey === "salla") await redisClient.del("salla:access_token").catch(() => undefined);
      await logEvent(currentConnection ? "SALLA_CONNECTION_PENDING" : "SALLA_CONNECTION_CREATED", { service: serviceKey });
    } else if (event === "order.created") {
      const customerPhone = normalizePhoneE164(
        `${data.customer?.mobile_code || ""}${data.customer?.mobile || ""}`,
      );
      const customerFirstName = data.customer?.first_name || "";
      const customerLastName = data.customer?.last_name || "";

      const items = data.items || [];

      if (!customerPhone) {
        return NextResponse.json(
          { success: false, error: "Bad Request: Missing phone number" },
          { status: 400 },
        );
      }

      if (items.length === 0) {
        return NextResponse.json(
          { success: false, error: "Bad Request: No items found in order" },
          { status: 400 },
        );
      }

      const sallaProductNames = Array.from(
        new Set(items.map((item) => item.name).filter((name): name is string => Boolean(name))),
      ) as string[];

      const allAvailableCourses = await prisma.availableCourses.findMany({
        where: { isActive: true },
        select: {
          id: true,
          shortCode: true,
        },
      });

      const matchedCourses = allAvailableCourses.filter((course) =>
        sallaProductNames.some((productName) =>
          productName.toLowerCase().includes(course.shortCode.toLowerCase()),
        ),
      );

      if (matchedCourses.length === 0) {
        return NextResponse.json({ success: true }, { status: 200 });
      }

      const isBanned = await prisma.bannedUsers.findUnique({
        where: { phone: customerPhone },
        select: { id: true },
      });

      if (isBanned) {
        return NextResponse.json({ success: true }, { status: 200 });
      }

      const merchant = parsedPayload.data.merchant;
      const merchantId = merchant && typeof merchant === "object" && "id" in merchant ? String(merchant.id) : String(merchant);
      const eventKey = crypto.createHash("sha256")
        .update(JSON.stringify([merchantId, event, data.id == null ? rawBody : String(data.id)]))
        .digest("hex");

      // The event marker and entitlement changes commit together. A redelivery
      // never moves activatedAt or partially applies a multi-course purchase.
      for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
          await prisma.$transaction(async (tx) => {
            await tx.sallaWebhookEvent.create({ data: { id: eventKey, event } });
            const isRegistered = await tx.user.findUnique({ where: { phone: customerPhone }, select: { id: true } });
            if (isRegistered) {
              for (const course of matchedCourses) {
                await tx.activatedCourses.upsert({
                  where: { userId_courseId: { userId: isRegistered.id, courseId: course.id } },
                  create: { userId: isRegistered.id, courseId: course.id },
                  update: { isActive: true },
                });
              }
              return;
            }

            const existing = await tx.knownAllowed.findUnique({ where: { phone: customerPhone }, select: { id: true } });
            const allowed = existing
              ? await tx.knownAllowed.update({ where: { phone: customerPhone }, data: { firstName: customerFirstName, lastName: customerLastName }, select: { id: true } })
              : await tx.knownAllowed.create({ data: { phone: customerPhone, firstName: customerFirstName, lastName: customerLastName, availableCoursesId: matchedCourses[0]?.id ?? null }, select: { id: true } });
            await tx.knownAllowedCourse.createMany({
              data: matchedCourses.map((course) => ({ knownAllowedId: allowed.id, courseId: course.id, courseShortCode: course.shortCode })),
              skipDuplicates: true,
            });
          }, { isolationLevel: "Serializable" });
          return NextResponse.json({ success: true }, { status: 200 });
        } catch (error) {
          const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
          if (code === "P2002") {
            const processed = await prisma.sallaWebhookEvent.findUnique({ where: { id: eventKey }, select: { id: true } });
            if (processed) return NextResponse.json({ success: true }, { status: 200 });
          }
          if (attempt < 2 && (code === "P2002" || code === "P2034")) continue;
          throw error;
        }
      }
    }

    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error: unknown) {
    await logEvent("WEBHOOK_ERROR", { error: error instanceof Error ? error.message : String(error) });
    return NextResponse.json(
      { success: false, error: "Internal Server Error" },
      { status: 500 },
    );
  }
}
