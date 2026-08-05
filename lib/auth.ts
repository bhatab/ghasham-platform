import { cookies } from "next/headers";
import { cache } from "react";

import { verifyToken } from "@/lib/jwt";

export interface CurrentUser {
  id: string;
  firstName: string | null;
  lastName: string | null;
  phone: string;
  avatar: string | null;
  isAdmin: boolean;
  permissions: string;
}

export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const token = (await cookies()).get("access_token")?.value;
  const payload = token ? await verifyToken(token) : null;

  if (!payload?.userId || !payload.phone) return null;

  return {
    id: payload.userId,
    firstName: payload.firstName,
    lastName: payload.lastName,
    phone: payload.phone,
    avatar: payload.avatar,
    isAdmin: payload.isAdmin,
    permissions: payload.permissions ?? "0",
  };
});
