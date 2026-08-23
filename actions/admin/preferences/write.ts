"use server";

import { cookies } from "next/headers";

import { getAdminActor } from "@/lib/admin";

export async function updateAdminPreference(
  key: "locale" | "theme",
  value: string,
): Promise<void> {
  const guard = await getAdminActor();
  if (!guard) return;

  const allowed =
    key === "locale"
      ? new Set(["ar", "en"])
      : new Set(["light", "dark", "system"]);
  if (!allowed.has(value)) return;

  (await cookies()).set(key, value, {
    httpOnly: false,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}
