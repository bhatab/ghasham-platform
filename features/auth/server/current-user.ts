import { getCurrentUser } from "@/lib/auth";

export async function getAuthenticatedUserId(): Promise<string | null> {
  const user = await getCurrentUser();
  return user?.id ?? null;
}
