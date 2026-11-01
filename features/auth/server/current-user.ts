import { cookies } from "next/headers";

import { verifyToken } from "@/lib/jwt";

export async function getAuthenticatedUserId(): Promise<string | null> {
  const token = (await cookies()).get("access_token")?.value;
  const payload = token ? await verifyToken(token) : null;
  return payload?.userId ?? null;
}
