import { redirect } from "next/navigation";

import { Permissions, PermissionSet, ALL_PERMISSIONS } from "@/lib/permissions";
import { getCurrentUser } from "@/lib/auth";

export async function requireAdminUser() {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  const permissions = getPermissionSetForUser(user);
  const canAccessAdmin =
    user.isAdmin ||
    permissions.has(Permissions.ADMIN_DASHBOARD_VIEW) ||
    permissions.hasAny([
      Permissions.USERS_VIEW,
      Permissions.BOOKS_VIEW,
      Permissions.FILES_UPLOAD,
    ]);

  if (!canAccessAdmin) {
    redirect("/login");
  }

  return { user, permissions };
}

export function getPermissionSetForUser(user: {
  permissions: string;
  isAdmin: boolean;
}) {
  if (user.isAdmin) {
    return PermissionSet.fromPermissions(ALL_PERMISSIONS);
  }

  return PermissionSet.fromHex(user.permissions);
}
