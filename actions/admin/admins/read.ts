"use server";

import { getAdminActor } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { PermissionSet, PermissionKey, Permissions } from "@/lib/permissions";

export interface AdminProfile {
  id: string;
  firstName: string | null;
  lastName: string | null;
  phone: string;
  isActive: boolean;
  /** Root admin (isAdmin=true) with full authority. */
  isRoot: boolean;
  /** Limited admin with an explicit permission mask. */
  isLimitedAdmin: boolean;
  permissionKeys: PermissionKey[];
  /** True when this row is the currently signed-in admin. */
  isSelf: boolean;
}

const BIT_TO_KEY: Record<number, PermissionKey> = Object.fromEntries(
  Object.entries(Permissions).map(([key, bit]) => [bit, key as PermissionKey]),
);

/**
 * Lists administrator accounts: root admins (isAdmin=true) plus limited
 * admins (permission-carrying users). Requires ADMINS_VIEW.
 */
export async function getAdmins(): Promise<AdminProfile[]> {
  const guard = await getAdminActor({ permission: "ADMINS_VIEW" });
  if (!guard) return [];

  const admins = await prisma.user.findMany({
    where: {
      OR: [{ isAdmin: true }, { permissions: { not: "0" } }],
    },
    orderBy: [{ isAdmin: "desc" }, { createdAt: "asc" }],
    select: {
      id: true,
      firstName: true,
      lastName: true,
      phone: true,
      isActive: true,
      isAdmin: true,
      permissions: true,
      createdAt: true,
    },
  });

  return admins.map((admin) => {
    const isRoot = admin.isAdmin;
    const permissionKeys = isRoot
      ? []
      : PermissionSet.fromHex(admin.permissions)
          .toPermissionsArray()
          .map((bit) => BIT_TO_KEY[bit])
          .filter((key): key is PermissionKey => Boolean(key));

    return {
      id: admin.id,
      firstName: admin.firstName,
      lastName: admin.lastName,
      phone: admin.phone,
      isActive: admin.isActive,
      isRoot,
      isLimitedAdmin: !isRoot && admin.permissions !== "0",
      permissionKeys,
      isSelf: admin.id === guard.user.id,
    };
  });
}
