"use server";

import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";
import bcrypt from "bcrypt";

import prisma from "@/lib/prisma";
import { generateAccessToken, generateRefreshToken } from "@/lib/jwt";

export async function loginAction(formData: FormData) {
  const t = await getTranslations("Auth");

  const phone = formData.get("phone") as string;
  const password = formData.get("password") as string;

  if (!phone || !password) {
    return { error: t("fieldsRequired"), status: 400 };
  }

  try {
    const user = await prisma.user.findUnique({
      where: { phone },
    });

    if (!user) {
      return { error: t("invalidCredentials"), status: 401 };
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);
    const isAccountActive = user.isActive;
    if (!isPasswordValid || !isAccountActive) {
      return { error: t("invalidCredentials"), status: 401 };
    }

    const tokenPayload = { userId: user.id, isAdmin: user.isAdmin };
    const accessToken = await generateAccessToken(tokenPayload);
    const refreshToken = await generateRefreshToken({ userId: user.id });

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    await prisma.refreshToken.create({
      data: {
        userId: user.id,
        token: refreshToken,
        expiresAt,
      },
    });

    const cookieStore = await cookies();

    cookieStore.set("access_token", accessToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      maxAge: 15 * 60,
      path: "/",
    });

    cookieStore.set("refresh_token", refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      maxAge: 7 * 24 * 60 * 60,
      path: "/",
    });

    return { success: true };
  } catch (error) {
    return { error: "Internal Server Error", status: 500 };
  }
}
