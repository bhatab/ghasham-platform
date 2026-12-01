import { cookies } from "next/headers";

import { getCurrentUser } from "@/lib/auth";
import { hashRefreshToken } from "@/lib/security/refresh-token";
import prisma from "@/lib/prisma";

export async function getCurrentUserDevices() {
  const cookieStore = await cookies();
  const currentRefreshToken = cookieStore.get("refresh_token")?.value;
  const user = await getCurrentUser();
  if (!user) return null;

  const [currentDevice, devices] = await Promise.all([
    currentRefreshToken
      ? prisma.refreshToken.findUnique({
          where: { token: hashRefreshToken(currentRefreshToken), userId: user.id },
          select: { id: true },
        })
      : Promise.resolve(null),
    prisma.refreshToken.findMany({
      where: { userId: user.id },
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
