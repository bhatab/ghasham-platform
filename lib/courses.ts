import { cookies } from "next/headers";
import { cache } from "react";

import type { CurrentUser } from "@/lib/auth";
import prisma from "@/lib/prisma";

export const ACTIVE_COURSE_COOKIE = "active_course_id";

export interface CourseAccessOption {
  id: string;
  shortCode: string;
  isAvailable: boolean;
  isActivated: boolean;
}

export const getCourseAccessOptions = cache(
  async (user: CurrentUser | null): Promise<CourseAccessOption[]> => {
    const courses = await prisma.availableCourses.findMany({
      where: { isActive: true },
      orderBy: { startingDate: "desc" },
      select: {
        id: true,
        shortCode: true,
        isActive: true,
        activatedCourses: user
          ? {
              where: {
                userId: user.id,
                isActive: true,
              },
              select: {
                id: true,
              },
              take: 1,
            }
          : false,
      },
    });

    return courses.map((course) => ({
      id: course.id,
      shortCode: course.shortCode,
      isAvailable: course.isActive,
      isActivated:
        Boolean(user?.isAdmin) ||
        ("activatedCourses" in course && course.activatedCourses.length > 0),
    }));
  },
);

export async function getSelectedCourse(user: CurrentUser | null) {
  const courseOptions = await getCourseAccessOptions(user);
  const cookieCourseId = (await cookies()).get(ACTIVE_COURSE_COOKIE)?.value;
  const activatedCourses = courseOptions.filter((course) => course.isActivated);
  const selectedCourse =
    activatedCourses.find((course) => course.id === cookieCourseId) ??
    activatedCourses[0] ??
    null;

  return {
    courseOptions,
    selectedCourse,
  };
}
