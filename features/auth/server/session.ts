import { cookies, headers } from "next/headers";
import { userAgent } from "next/server";

import prisma from "@/lib/prisma";
import { generateAccessToken } from "@/lib/jwt";
import { createRefreshToken, hashRefreshToken } from "@/lib/security/refresh-token";

const ACCESS_TOKEN_MAX_AGE = 15 * 60;
const REFRESH_TOKEN_MAX_AGE = 7 * 24 * 60 * 60;

export interface SessionUser {
  id: string;
  preferredLocale: string;
}

function authCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict" as const,
    path: "/",
  };
}


export async function createSession(user: SessionUser): Promise<void> {
  const accessToken = await generateAccessToken({ userId: user.id });
  const refreshToken = createRefreshToken();
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_MAX_AGE * 1000);
  const ua = userAgent({ headers: await headers() });

  const activeDevices = await prisma.refreshToken.findMany({
    where: {
      userId: user.id,
      isRevoked: false,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });

  const sessionsToRevoke = activeDevices.slice(0, Math.max(0, activeDevices.length - 2));
  if (sessionsToRevoke.length) {
    await prisma.refreshToken.updateMany({
      where: { id: { in: sessionsToRevoke.map((session) => session.id) } },
      data: { isRevoked: true, revokedBy: "System" },
    });
  }

  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      token: hashRefreshToken(refreshToken),
      deviceName: ua.device.model || [ua.browser.name, ua.os.name].filter(Boolean).join(" · ") || "Unknown Device",
      deviceType: ua.device.type || "desktop",
      isRevoked: false,
      expiresAt,
    },
  });

  const cookieStore = await cookies();
  cookieStore.set("access_token", accessToken, {
    ...authCookieOptions(),
    maxAge: ACCESS_TOKEN_MAX_AGE,
  });
  cookieStore.set("refresh_token", refreshToken, {
    ...authCookieOptions(),
    maxAge: REFRESH_TOKEN_MAX_AGE,
  });
  cookieStore.set("locale", user.preferredLocale === "en" ? "en" : "ar", {
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 365 * 24 * 60 * 60,
  });
}


export async function refreshAccessSession(userId: string): Promise<number> {
  const accessToken = await generateAccessToken({ userId });
  const cookieStore = await cookies();
  cookieStore.set("access_token", accessToken, {
    ...authCookieOptions(),
    maxAge: ACCESS_TOKEN_MAX_AGE,
  });
  return Date.now() + ACCESS_TOKEN_MAX_AGE * 1000;
}
