import { decrypt } from "@/lib/crypto";
import { logEvent, maskPhoneForLog } from "@/lib/logger";
import prisma from "@/lib/prisma";
import { redisClient } from "@/lib/redis";

const ACCESS_TOKEN_CACHE_KEY = "salla:access_token";
const ORDER_CACHE_SECONDS = 24 * 60 * 60;
const REQUEST_TIMEOUT_MS = 10_000;

export interface SallaOrderMatch {
  first_name: string;
  last_name: string;
  course_ids: string[];
  // Kept optional so an older cached value can still be consumed safely.
  course_id?: string;
}

async function readCache(key: string): Promise<string | null> {
  try {
    return await redisClient.get(key);
  } catch {
    return null;
  }
}

async function writeCache(key: string, value: string, ttlSeconds: number) {
  try {
    await redisClient.set(key, value, "EX", ttlSeconds);
  } catch {
    // Redis is an optimization here; Salla verification must still work without it.
  }
}

async function getSallaAccessToken(): Promise<string | null> {
  const cachedToken = await readCache(ACCESS_TOKEN_CACHE_KEY);
  if (cachedToken) return cachedToken;

  try {
    const tokenRecord = await prisma.apiTokens.findUnique({
      where: { service: "salla" },
      select: { accessToken: true, expiresAt: true },
    });

    if (!tokenRecord || tokenRecord.expiresAt <= new Date()) return null;

    const decrypted = decrypt(tokenRecord.accessToken);
    if (!decrypted) return null;

    const secondsUntilExpiry = Math.floor(
      (tokenRecord.expiresAt.getTime() - Date.now()) / 1000,
    );
    const cacheSeconds = Math.max(30, Math.min(secondsUntilExpiry, 3600));
    await writeCache(ACCESS_TOKEN_CACHE_KEY, decrypted, cacheSeconds);

    return decrypted;
  } catch (error: unknown) {
    await logEvent("SALLA_TOKEN_READ_ERROR", {
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}

function parseCachedOrder(value: string): SallaOrderMatch | null {
  try {
    const parsed = JSON.parse(value) as Partial<SallaOrderMatch>;
    const courseIds = Array.isArray(parsed.course_ids)
      ? parsed.course_ids.filter((id): id is string => typeof id === "string")
      : typeof parsed.course_id === "string"
        ? [parsed.course_id]
        : [];

    if (courseIds.length === 0) return null;

    return {
      first_name: typeof parsed.first_name === "string" ? parsed.first_name : "",
      last_name: typeof parsed.last_name === "string" ? parsed.last_name : "",
      course_ids: courseIds,
      ...(typeof parsed.course_id === "string" ? { course_id: parsed.course_id } : {}),
    };
  } catch {
    return null;
  }
}

/**
 * Verifies whether a phone number has qualifying Salla orders for active courses.
 * Redis is used only as a best-effort cache; database/API verification remains usable
 * if the cache is unavailable.
 */
export async function checkStoreOrder(phone: string): Promise<SallaOrderMatch | null> {
  const cacheKey = `salla:order_check:${phone}`;
  const cachedResult = await readCache(cacheKey);
  if (cachedResult) {
    const parsed = parseCachedOrder(cachedResult);
    if (parsed) {
      const activeCourses = await prisma.availableCourses.findMany({
        where: { id: { in: parsed.course_ids }, isActive: true },
        select: { id: true },
      });
      if (activeCourses.length > 0) {
        const activeIds = new Set(activeCourses.map((course) => course.id));
        return {
          ...parsed,
          course_ids: parsed.course_ids.filter((id) => activeIds.has(id)),
        };
      }
    }
  }

  const token = await getSallaAccessToken();
  if (!token) return null;

  try {
    const courses = await prisma.availableCourses.findMany({
      where: { isActive: true },
      select: {
        id: true,
        shortCode: true,
        startingDate: true,
        endingDate: true,
      },
    });

    if (courses.length === 0) return null;

    const timestamps = courses.flatMap((course) => [
      course.startingDate.getTime(),
      course.endingDate.getTime(),
    ]);
    const minDate = new Date(Math.min(...timestamps));
    const maxDate = new Date(Math.max(...timestamps));
    const params = new URLSearchParams({
      keyword: phone,
      from_date: minDate.toISOString().slice(0, 10),
      to_date: maxDate.toISOString().slice(0, 10),
    });

    const response = await fetch(
      `https://api.salla.dev/admin/v2/orders?${params.toString()}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      },
    );

    if (!response.ok) {
      await logEvent("SALLA_API_ERROR", { status: response.status, phone: maskPhoneForLog(phone) });
      return null;
    }

    const data = (await response.json()) as {
      data?: Array<{
        date?: { date?: string };
        items?: Array<{ name?: string }>;
        customer?: { first_name?: string; last_name?: string };
      }>;
    };

    if (!Array.isArray(data.data)) return null;

    const courseIds = new Set<string>();
    let firstName = "";
    let lastName = "";

    for (const order of data.data) {
      const orderDate = new Date(order.date?.date ?? "");
      if (Number.isNaN(orderDate.getTime()) || !Array.isArray(order.items)) continue;

      for (const item of order.items) {
        const normalizedItemName = item.name?.toLowerCase() ?? "";
        for (const course of courses) {
          if (
            normalizedItemName.includes(course.shortCode.toLowerCase()) &&
            orderDate >= course.startingDate &&
            orderDate <= course.endingDate
          ) {
            courseIds.add(course.id);
            firstName ||= order.customer?.first_name || "";
            lastName ||= order.customer?.last_name || "";
          }
        }
      }
    }

    if (courseIds.size === 0) {
      await logEvent("SALLA_ORDER_NOT_FOUND", { phone: maskPhoneForLog(phone) });
      return null;
    }

    const result: SallaOrderMatch = {
      first_name: firstName,
      last_name: lastName,
      course_ids: Array.from(courseIds),
    };
    await writeCache(cacheKey, JSON.stringify(result), ORDER_CACHE_SECONDS);
    return result;
  } catch (error: unknown) {
    await logEvent("CHECK_STORE_ORDER_EXCEPTION", {
      phone: maskPhoneForLog(phone),
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}
