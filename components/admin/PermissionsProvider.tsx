"use client";

import * as React from "react";

import { ALL_PERMISSIONS, PermissionSet } from "@/lib/permissions";

interface PermissionsContextValue {
  isAdmin: boolean;
  permissions: PermissionSet;
  can: (key: Parameters<PermissionSet["can"]>[0]) => boolean;
  canAny: (keys: Parameters<PermissionSet["canAny"]>[0]) => boolean;
  canAll: (keys: Parameters<PermissionSet["canAll"]>[0]) => boolean;
}

const PermissionsContext = React.createContext<PermissionsContextValue | null>(
  null,
);

interface PermissionsProviderProps {
  isAdmin: boolean;
  permissionsHex: string;
  children: React.ReactNode;
}

export function PermissionsProvider({
  isAdmin,
  permissionsHex,
  children,
}: PermissionsProviderProps) {
  const value = React.useMemo<PermissionsContextValue>(() => {
    const permissionSet = isAdmin
      ? PermissionSet.fromPermissions(ALL_PERMISSIONS)
      : PermissionSet.fromHex(permissionsHex);

    return {
      isAdmin,
      permissions: permissionSet,
      can: (key) => permissionSet.can(key),
      canAny: (keys) => permissionSet.canAny(keys),
      canAll: (keys) => permissionSet.canAll(keys),
    };
  }, [isAdmin, permissionsHex]);

  return (
    <PermissionsContext.Provider value={value}>
      {children}
    </PermissionsContext.Provider>
  );
}

export function usePermissions(): PermissionsContextValue {
  const context = React.useContext(PermissionsContext);
  if (!context) {
    throw new Error("usePermissions must be used within <PermissionsProvider>");
  }
  return context;
}
