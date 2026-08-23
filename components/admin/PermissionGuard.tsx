"use client";

import * as React from "react";

import type { PermissionKey } from "@/lib/permissions";
import { usePermissions } from "@/components/admin/PermissionsProvider";

interface PermissionGuardProps {
  /** Single permission required to render children. */
  permission?: PermissionKey;
  /** Any of these permissions grants access. */
  anyOf?: PermissionKey[];
  /** All of these permissions are required. */
  allOf?: PermissionKey[];
  children: React.ReactNode;
}

/**
 * Conditionally renders `children` only when the current user holds the
 * requested permission(s). Silent when unauthorized — the markup simply
 * does not exist on the page.
 *
 * Usage:
 *   <PermissionGuard permission="USERS_EDIT">…</PermissionGuard>
 *   <PermissionGuard anyOf={["BOOKS_CREATE", "FILES_UPLOAD"]}>…</PermissionGuard>
 */
export function PermissionGuard({
  permission,
  anyOf,
  allOf,
  children,
}: PermissionGuardProps) {
  const { can, canAny, canAll } = usePermissions();

  const allowed = React.useMemo(() => {
    if (permission) return can(permission);
    if (anyOf) return canAny(anyOf);
    if (allOf) return canAll(allOf);
    return true;
  }, [permission, anyOf, allOf, can, canAny, canAll]);

  if (!allowed) return null;

  return <>{children}</>;
}
