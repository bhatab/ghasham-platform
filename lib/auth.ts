import { cookies } from "next/headers";
import { cache } from "react";

import prisma from "@/lib/prisma";
import { hashRefreshToken } from "@/lib/security/refresh-token";
import { isSessionUsable } from "@/features/auth/server/session-state";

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
 * The durable refresh session is authoritative on every request. This keeps
 * revoked devices out even while their short-lived access JWT is unexpired,
 * and bridges an expired access cookie without a guest render.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const cookieStore = await cookies();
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
  if (!isSessionUsable(session)) return null;
  return mapUnbannedCurrentUser(session.user);
});
