import { cookies } from "next/headers";

import { verifyToken } from "@/lib/jwt";
import { hashRefreshToken } from "@/lib/security/refresh-token";
import prisma from "@/lib/prisma";

export async function getCurrentUserDevices() {
  const cookieStore = await cookies();
  const token = cookieStore.get("access_token")?.value;
  const currentRefreshToken = cookieStore.get("refresh_token")?.value;
  const payload = token ? await verifyToken(token) : null;

  if (!payload?.userId) return null;

  const [currentDevice, devices] = await Promise.all([
    currentRefreshToken
      ? prisma.refreshToken.findUnique({
          where: { token: hashRefreshToken(currentRefreshToken), userId: payload.userId },
          select: { id: true },
        })
      : Promise.resolve(null),
    prisma.refreshToken.findMany({
      where: { userId: payload.userId },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        deviceName: true,
        deviceType: true,
        createdAt: true,
        expiresAt: true,
        isRevoked: true,
        revokedBy: true,
      },
    }),
  ]);

  const currentTime = new Date();
  return devices.map((device) => ({
    ...device,
    isCurrent: device.id === currentDevice?.id,
    isExpired: device.expiresAt <= currentTime,
  }));
}
