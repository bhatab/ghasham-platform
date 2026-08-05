import { cookies } from "next/headers";

import prisma from "@/lib/prisma";
import { verifyToken } from "@/lib/jwt";

export async function getCurrentUserDevices() {
  const cookieStore = await cookies();
  const token = cookieStore.get("access_token")?.value;
  const currentRefreshToken = cookieStore.get("refresh_token")?.value;
  const payload = token ? await verifyToken(token) : null;

  if (!payload?.userId) return null;

  const currentDevice = currentRefreshToken
    ? await prisma.refreshToken.findUnique({
        where: { token: currentRefreshToken, userId: payload.userId },
        select: { id: true },
      })
    : null;

  const devices = await prisma.refreshToken.findMany({
    where: { userId: payload.userId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      deviceName: true,
      deviceType: true,
      createdAt: true,
      updatedAt: true,
      expiresAt: true,
      isRevoked: true,
      revokedBy: true,
    },
  });

  const currentTime = new Date();
  return devices.map((device) => ({
    ...device,
    isCurrent: device.id === currentDevice?.id,
    isExpired: device.expiresAt <= currentTime,
  }));
}
