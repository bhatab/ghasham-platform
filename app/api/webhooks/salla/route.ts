import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { normalizePhoneE164 } from "@/lib/utils";
import { logEvent } from "@/lib/logger";
import crypto from "crypto";
import { encrypt } from "@/lib/crypto";

/**
 * Handles incoming Salla webhook requests.
 *
 * @param {Request} request The incoming request object.
 * @returns {Promise<Response>} A Promise that resolves to the response object.
 */
export async function POST(request: Request) {
  try {
    const sallaSignature = request.headers.get("x-salla-signature");
    const webhookSecret = process.env.WEBHOOK_SECRET;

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

    const body = JSON.parse(rawBody);
    const { event, merchant, data } = body;

    if (!event || !merchant || !data) {
      return NextResponse.json(
        { success: false, error: "Bad Request: Missing required fields" },
        { status: 400 },
      );
    }

    if (event === "app.store.authorize") {
      const { access_token, refresh_token, expires } = data;
      const expiresAt = new Date(expires * 1000);
      const serviceKey = `sallaPending`;

      await prisma.apiTokens.upsert({
        where: { service: serviceKey },
        update: {
          accessToken: encrypt(access_token) as string,
          refreshToken: encrypt(refresh_token) as string,
          expiresAt,
        },
        create: {
          service: serviceKey,
          accessToken: encrypt(access_token) as string,
          refreshToken: encrypt(refresh_token) as string,
          expiresAt,
        },
      });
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
        new Set(items.map((item: any) => item.name).filter(Boolean)),
      ) as string[];

      const allAvailableCourses = await prisma.availableCourses.findMany({
        select: {
          id: true,
          courseName: true,
          shortCode: true,
        },
      });

      const matchedCourses = allAvailableCourses.filter((course) =>
        sallaProductNames.some((productName) =>
          productName.toLowerCase().includes(course.courseName.toLowerCase()),
        ),
      );

      if (matchedCourses.length === 0) {
        return NextResponse.json({ success: true }, { status: 200 });
      }

      const isBanned = await prisma.bannedUsers.findUnique({
        where: { phone: customerPhone },
      });

      if (isBanned) {
        return NextResponse.json({ success: true }, { status: 200 });
      }

      const isRegistered = await prisma.user.findUnique({
        where: { phone: customerPhone },
      });

      if (isRegistered) {
        await prisma.activatedCourses.createMany({
          data: matchedCourses.map((course) => ({
            userId: isRegistered.id,
            courseId: course.id,
          })),
          skipDuplicates: true,
        });

        return NextResponse.json({ success: true }, { status: 200 });
      }

      const newShortCodes = matchedCourses.map((course) => course.shortCode);
      const existingRecord = await prisma.knownAllowed.findUnique({
        where: { phone: customerPhone },
      });

      let finalShortCodesString = "";

      if (existingRecord) {
        const existingCodes = existingRecord.courseShortCode
          ? existingRecord.courseShortCode.split(",").map((c) => c.trim())
          : [];

        const combinedCodes = Array.from(
          new Set([...existingCodes, ...newShortCodes]),
        );
        finalShortCodesString = combinedCodes.join(", ");

        await prisma.knownAllowed.update({
          where: { phone: customerPhone },
          data: {
            firstName: customerFirstName,
            lastName: customerLastName,
            courseShortCode: finalShortCodesString,
          },
        });
      } else {
        finalShortCodesString = newShortCodes.join(", ");

        await prisma.knownAllowed.create({
          data: {
            phone: customerPhone,
            firstName: customerFirstName,
            lastName: customerLastName,
            courseShortCode: finalShortCodesString,
          },
        });
      }
    }

    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error: any) {
    await logEvent("WEBHOOK_ERROR", { error: error.message });
    return NextResponse.json(
      { success: false, error: "Internal Server Error" },
      { status: 500 },
    );
  }
}
