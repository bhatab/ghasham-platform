"use server";

import { cookies } from "next/headers";

import { getCurrentUser } from "@/lib/auth";
import { ACTIVE_COURSE_COOKIE } from "@/lib/courses";
import prisma from "@/lib/prisma";

export async function selectActiveCourse(courseId: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false };

  const hasAccess = user.isAdmin
    ? Boolean(
        await prisma.availableCourses.findFirst({
          where: { id: courseId, isActive: true },
          select: { id: true },
        }),
      )
    : Boolean(
        await prisma.activatedCourses.findFirst({
          where: {
            userId: user.id,
            courseId,
            isActive: true,
            course: { isActive: true },
          },
          select: { id: true },
        }),
      );

  if (!hasAccess) return { ok: false };

  (await cookies()).set(ACTIVE_COURSE_COOKIE, courseId, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });

  return { ok: true };
}
