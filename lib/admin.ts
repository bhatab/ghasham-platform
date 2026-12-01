import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";

import { PermissionKey, PermissionSet, ALL_PERMISSIONS } from "@/lib/permissions";
import { getCurrentUser, CurrentUser } from "@/lib/auth";
import prisma from "@/lib/prisma";

export interface AdminAccess {
  user: CurrentUser;
  permissions: PermissionSet;
}

type PermissionRequirement =
  | { permission: PermissionKey }
  | { anyOf: PermissionKey[] }
  | { allOf: PermissionKey[] };

function isPermissionRequirement(
  value: unknown,
): value is PermissionRequirement {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return "permission" in record || "anyOf" in record || "allOf" in record;
}

function hasPermissionSet(
  permissions: PermissionSet,
  requirement: PermissionRequirement,
): boolean {
  if ("permission" in requirement) {
    return permissions.can(requirement.permission);
  }
  if ("anyOf" in requirement) {
    return permissions.canAny(requirement.anyOf);
  }
  return permissions.canAll(requirement.allOf);
}

function buildPermissionSet(user: {
  permissions: string;
  isAdmin: boolean;
}): PermissionSet {
  if (user.isAdmin) {
    return PermissionSet.fromPermissions(ALL_PERMISSIONS);
  }
  return PermissionSet.fromHex(user.permissions);
}

function hasAnyAdminAccess(permissions: PermissionSet): boolean {
  return !permissions.isEmpty();
}

/**
 * Re-reads privileged identity from the database on every request boundary.
 * The access token proves the session, but it is deliberately not the source
 * of truth for admin status or permissions: revoking access must take effect
 * immediately instead of waiting for a token refresh.
 */
const getFreshAdminUser = cache(async (): Promise<CurrentUser | null> => {
  const sessionUser = await getCurrentUser();
  if (!sessionUser) return null;

  const user = await prisma.user.findUnique({
    where: { id: sessionUser.id },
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
      mustChangePassword: true,
      aiBlocked: true,
    },
  });

  if (!user?.isActive) return null;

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
    permissions: user.permissions,
    mustChangePassword: user.mustChangePassword,
    aiBlocked: user.aiBlocked,
  };
});

/**
 * Guards an admin page.
 *
 * Options:
 *  - no requirement        → any user with admin access
 *  - { permission }        → user must hold a single permission
 *  - { anyOf: [...] }      → user must hold at least one of the permissions
 *  - { allOf: [...] }      → user must hold every permission
 *  - { isRootAdmin: true } → only full root admins
 *
 * Returns `{ user, permissions }` when authorized, otherwise redirects to /login.
 */
export async function requireAdminUser(
  requirement?: PermissionRequirement | { isRootAdmin?: boolean },
): Promise<AdminAccess> {
  const user = await getFreshAdminUser();

  if (!user) {
    redirect("/login");
  }
  if (user.mustChangePassword) redirect("/change-password");

  const permissions = buildPermissionSet(user);
  const isRootAdmin = user.isAdmin;

  if (!requirement) {
    if (!isRootAdmin && !hasAnyAdminAccess(permissions)) {
      redirect("/");
    }
    return { user, permissions };
  }

  if ("isRootAdmin" in requirement) {
    if (!isRootAdmin) redirect("/");
    return { user, permissions };
  }

  if (!isPermissionRequirement(requirement)) {
    redirect("/");
  }

  const permissionRequirement = requirement as PermissionRequirement;
  if (!hasPermissionSet(permissions, permissionRequirement)) {
    redirect("/");
  }

  return { user, permissions };
}

/**
 * Lightweight guard for Server Actions / Route Handlers.
 * Never redirects — returns `null` on failure so callers can bail early
 * with a meaningful error instead of throwing.
 */
export async function getAdminActor(
  requirement?: PermissionRequirement | { isRootAdmin?: boolean },
): Promise<AdminAccess | null> {
  const user = await getFreshAdminUser();
  if (!user || user.mustChangePassword) return null;

  const permissions = buildPermissionSet(user);
  const isRootAdmin = user.isAdmin;

  if (!requirement) {
    if (!isRootAdmin && !hasAnyAdminAccess(permissions)) return null;
    return { user, permissions };
  }

  if ("isRootAdmin" in requirement) {
    if (!isRootAdmin) return null;
    return { user, permissions };
  }

  if (!isPermissionRequirement(requirement)) return null;

  const permissionRequirement = requirement as PermissionRequirement;
  if (!hasPermissionSet(permissions, permissionRequirement)) return null;

  return { user, permissions };
}


async function hasAdminCourseAccess(user: CurrentUser, courseId: string): Promise<boolean> {
  if (user.isAdmin) return true;
  const enrollment = await prisma.activatedCourses.findUnique({
    where: { userId_courseId: { userId: user.id, courseId } },
    select: { isActive: true },
  });
  return enrollment?.isActive === true;
}

export async function requireAdminCourseAccess(
  courseId: string,
  requirement?: PermissionRequirement,
): Promise<AdminAccess> {
  const access = await requireAdminUser(requirement);
  if (!(await hasAdminCourseAccess(access.user, courseId))) {
    redirect("/admin/content");
  }
  return access;
}

export async function getAdminCourseActor(
  courseId: string,
  requirement?: PermissionRequirement,
): Promise<AdminAccess | null> {
  const access = await getAdminActor(requirement);
  if (!access) return null;
  return (await hasAdminCourseAccess(access.user, courseId)) ? access : null;
}

/** @deprecated Use buildPermissionSet via getAdminActor/requireAdminUser. */
export function getPermissionSetForUser(user: {
  permissions: string;
  isAdmin: boolean;
}): PermissionSet {
  return buildPermissionSet(user);
}
