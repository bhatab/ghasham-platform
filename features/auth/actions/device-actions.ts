"use server";

import { revalidatePath } from "next/cache";

import prisma from "@/lib/prisma";
import { deviceIdSchema } from "@/features/auth/schemas/actions";
import { getAuthenticatedUserId } from "@/features/auth/server/current-user";

export async function disableDevice(deviceId: string) {
  const parsedDeviceId = deviceIdSchema.safeParse(deviceId);
  if (!parsedDeviceId.success) return { error: "INVALID_DEVICE", status: 400 };

  const userId = await getAuthenticatedUserId();
  if (!userId) return { error: "UNAUTHORIZED", status: 401 };

  const result = await prisma.refreshToken.updateMany({
    where: { id: parsedDeviceId.data, userId, isRevoked: false },
    data: { isRevoked: true, revokedBy: "User" },
  });

  revalidatePath("/devices");
  return { success: result.count > 0 };
}

export async function deleteDisabledDevice(deviceId: string) {
  const parsedDeviceId = deviceIdSchema.safeParse(deviceId);
  if (!parsedDeviceId.success) return { error: "INVALID_DEVICE", status: 400 };

  const userId = await getAuthenticatedUserId();
  if (!userId) return { error: "UNAUTHORIZED", status: 401 };

  const result = await prisma.refreshToken.deleteMany({
    where: {
      id: parsedDeviceId.data,
      userId,
      OR: [{ isRevoked: true }, { expiresAt: { lte: new Date() } }],
    },
  });

  revalidatePath("/devices");
  return { success: result.count > 0 };
}

export async function deleteAllDisabledDevices() {
  const userId = await getAuthenticatedUserId();
  if (!userId) return { error: "UNAUTHORIZED", status: 401 };
  const result = await prisma.refreshToken.deleteMany({
    where: { userId, OR: [{ isRevoked: true }, { expiresAt: { lte: new Date() } }] },
  });
  revalidatePath("/devices");
  return { success: true, deletedCount: result.count };
}

