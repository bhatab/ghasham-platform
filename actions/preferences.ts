"use server";

import { cookies } from "next/headers";

import { getCurrentUser } from "@/lib/auth";
import prisma from "@/lib/prisma";

export async function updatePreferredLocale(localeRaw: string) {
  const locale = localeRaw === "en" ? "en" : "ar";
  const user = await getCurrentUser();

  if (user) {
    await prisma.user.update({
      where: { id: user.id },
      data: { preferredLocale: locale },
      select: { id: true },
    });
  }

  (await cookies()).set("locale", locale, {
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 365 * 24 * 60 * 60,
  });

  return { success: true, locale };
}
