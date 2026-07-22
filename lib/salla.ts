import { decrypt } from "@/lib/crypto";
import prisma from "@/lib/prisma";
import { logEvent } from "@/lib/logger";
import { redisClient } from "@/lib/redis";
/**
 * Retrieves and decrypts the Salla API access token from the database.
 *
 * @returns {Promise<string | null>} The decrypted access token, or null if not found or decryption fails.
 */
// في ملف lib/salla.ts
async function getSallaAccessToken(): Promise<string | null> {
  const CACHE_KEY = "salla:access_token";

  try {
    // 1. فحص الكاش في Redis أولاً
    const cachedToken = await redisClient.get(CACHE_KEY);
    if (cachedToken) return cachedToken;

    // 2. إذا لم يكن موجوداً، نجيبه من DB
    const tokenRecord = await prisma.apiTokens.findFirst({
      where: { service: "salla" },
    });

    if (!tokenRecord) return null;

    const decrypted = decrypt(tokenRecord.accessToken);

    // 3. حفظ التوكين في Redis لمدة ساعة (3600 ثانية)
    if (decrypted) {
      await redisClient.set(CACHE_KEY, decrypted, "EX", 3600);
    }

    return decrypted;
  } catch (error: any) {
    return null;
  }
}

/**
 * Verifies if a user has a qualifying Salla store order for an active course.
 * Searches orders using the user's phone number within the active courses' date range.
 *
 * @param {string} phone - The user's normalized phone number.
 * @returns {Promise<{first_name: string, last_name: string, course_id: string} | null>} Order details if a match is found, otherwise null.
 */
export async function checkStoreOrder(phone: string) {
  const CACHE_KEY = `salla:order_check:${phone}`;

  const cachedResult = await redisClient.get(CACHE_KEY);
  if (cachedResult) {
    return JSON.parse(cachedResult);
  }

  const token = await getSallaAccessToken();
  if (!token) return null;

  try {
    const courses = await prisma.availableCourses.findMany({
      where: { isActive: true },
      select: {
        id: true,
        courseName: true,
        startingDate: true,
        endingDate: true,
      },
    });

    if (courses.length === 0) return null;

    const coursesMap = new Map(courses.map((c) => [c.courseName, c]));

    const dates = courses.flatMap((c) => [
      c.startingDate.getTime(),
      c.endingDate.getTime(),
    ]);
    const minDate = new Date(Math.min(...dates));
    const maxDate = new Date(Math.max(...dates));

    const params = new URLSearchParams({
      keyword: phone,
      from_date: minDate.toISOString().split("T")[0],
      to_date: maxDate.toISOString().split("T")[0],
    });

    const response = await fetch(
      `https://api.salla.dev/admin/v2/orders?${params.toString()}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        next: { revalidate: 0 },
      },
    );

    if (!response.ok) {
      await logEvent("SALLA_API_ERROR", { status: response.status, phone });
      return null;
    }

    const data = await response.json();
    if (!data?.data || !Array.isArray(data.data)) return null;

    for (const order of data.data) {
      const orderDate = new Date(order.date?.date);
      if (isNaN(orderDate.getTime())) continue;

      if (!order.items || !Array.isArray(order.items)) continue;

      for (const item of order.items) {
        const course = coursesMap.get(item.name);

        if (
          course &&
          orderDate >= course.startingDate &&
          orderDate <= course.endingDate
        ) {
          await redisClient.set(
            CACHE_KEY,
            JSON.stringify({
              first_name: order.customer?.first_name || "",
              last_name: order.customer?.last_name || "",
              course_id: course.id,
            }),
            "EX",
            86400, // 1 day
          );

          return {
            first_name: order.customer?.first_name || "",
            last_name: order.customer?.last_name || "",
            course_id: course.id,
          };
        }
      }
    }

    await logEvent("SALLA_ORDER_NOT_FOUND", { phone });
    return null;
  } catch (error: any) {
    await logEvent("CHECK_STORE_ORDER_EXCEPTION", {
      phone,
      error: error.message,
    });
    return null;
  }
}
