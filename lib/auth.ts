import { cookies } from "next/headers";
import { cache } from "react";

import prisma from "@/lib/prisma";
import { verifyToken } from "@/lib/jwt";
import { hashRefreshToken } from "@/lib/security/refresh-token";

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
  mustChangePassword: boolean;
  aiBlocked: boolean;
}

const currentUserSelect = {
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
  mustChangePassword: true,
  aiBlocked: true,
  deletionScheduledFor: true,
} as const;

type CurrentUserRow = {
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
  isActive: boolean;
  isAdmin: boolean;
  permissions: string;
  mustChangePassword: boolean;
  aiBlocked: boolean;
  deletionScheduledFor: Date | null;
};

function mapCurrentUser(user: CurrentUserRow | null): CurrentUser | null {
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
    mustChangePassword: user.mustChangePassword,
    aiBlocked: user.aiBlocked,
  };
}

async function mapUnbannedCurrentUser(user: CurrentUserRow | null): Promise<CurrentUser | null> {
  const currentUser = mapCurrentUser(user);
  if (!currentUser) return null;

  const banned = await prisma.bannedUsers.findUnique({
    where: { phone: currentUser.phone },
    select: { id: true },
  });
  return banned ? null : currentUser;
}

/**
 * Resolves the signed-in identity. The normal path verifies the short-lived
 * access token. If it expired between navigations, a still-valid server-side
 * refresh session is accepted for that render so protected pages do not bounce
 * to /login while the client refreshes the access cookie.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const cookieStore = await cookies();
  const accessToken = cookieStore.get("access_token")?.value;
  const payload = accessToken ? await verifyToken(accessToken) : null;

  if (payload?.userId) {
    const user = await prisma.user.findUnique({ where: { id: payload.userId }, select: currentUserSelect });
    return mapUnbannedCurrentUser(user);
  }

  const refreshToken = cookieStore.get("refresh_token")?.value;
  if (!refreshToken) return null;
  const session = await prisma.refreshToken.findUnique({
    where: { token: hashRefreshToken(refreshToken) },
    select: {
      isRevoked: true,
      expiresAt: true,
      user: { select: currentUserSelect },
    },
  });
  if (!session || session.isRevoked || session.expiresAt <= new Date()) return null;
  return mapUnbannedCurrentUser(session.user);
});
