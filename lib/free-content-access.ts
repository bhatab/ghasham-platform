import "server-only";

import { redirect } from "next/navigation";

import type { CurrentUser } from "@/lib/auth";
import prisma from "@/lib/prisma";

export async function redirectPaidStudentFromFreeContent(
  user: CurrentUser | null,
  destination = "/my-content",
) {
  if (!user || user.isAdmin || user.permissions !== "0") return;

  const activeCourse = await prisma.activatedCourses.findFirst({
    where: {
      userId: user.id,
      isActive: true,
      course: { isActive: true },
    },
    select: { id: true },
  });

  if (activeCourse) redirect(destination);
}
