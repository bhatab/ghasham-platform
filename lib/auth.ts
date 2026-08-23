import { cookies } from "next/headers";
import { cache } from "react";

import prisma from "@/lib/prisma";
import { verifyToken } from "@/lib/jwt";

export interface CurrentUser {
  id: string;
  firstName: string | null;
  lastName: string | null;
  phone: string;
  avatar: string | null;
  gender: string | null;
  preferredLocale: string;
  onboardingStep: number;
  onboardingCompletedAt: Date | null;
  tourCompletedAt: Date | null;
  isAdmin: boolean;
  permissions: string;
}

/**
 * Resolves the signed-in identity and re-checks account state in the database.
 * This prevents a still-unexpired access token from keeping a disabled or
 * deletion-pending account usable on another device.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const token = (await cookies()).get("access_token")?.value;
  const payload = token ? await verifyToken(token) : null;

  if (!payload?.userId) return null;

  const user = await prisma.user.findUnique({
    where: { id: payload.userId },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      phone: true,
      avatar: true,
      gender: true,
      preferredLocale: true,
      onboardingStep: true,
      onboardingCompletedAt: true,
      tourCompletedAt: true,
      isActive: true,
      isAdmin: true,
      permissions: true,
      deletionScheduledFor: true,
    },
  });

  if (!user?.isActive || user.deletionScheduledFor) return null;

  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    phone: user.phone,
    avatar: user.avatar,
    gender: user.gender,
    preferredLocale: user.preferredLocale,
    onboardingStep: user.onboardingStep,
    onboardingCompletedAt: user.onboardingCompletedAt,
    tourCompletedAt: user.tourCompletedAt,
    isAdmin: user.isAdmin,
    permissions: user.permissions ?? "0",
  };
});
