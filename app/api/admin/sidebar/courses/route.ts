import { NextRequest, NextResponse } from "next/server";

import { getAdminActor } from "@/lib/admin";
import prisma from "@/lib/prisma";

const select = { id: true, shortCode: true, isActive: true } as const;

export async function GET(request: NextRequest) {
  const actor = await getAdminActor({ permission: "COURSES_VIEW" });
  if (!actor) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403, headers: { "Cache-Control": "no-store" } });

  const url = request.nextUrl;
  const currentId = url.searchParams.get("currentId");
  const cursor = url.searchParams.get("cursor");
  const where = actor.user.isAdmin
    ? {}
    : { activatedCourses: { some: { userId: actor.user.id, isActive: true } } };

  const [currentCourse, rows] = await Promise.all([
    currentId && /^[A-Za-z0-9_-]{1,191}$/.test(currentId)
      ? prisma.availableCourses.findFirst({ where: { ...where, id: currentId }, select })
      : Promise.resolve(null),
    url.searchParams.get("list") === "1"
      ? prisma.availableCourses.findMany({
          where,
          orderBy: [{ isActive: "desc" }, { shortCode: "asc" }, { id: "asc" }],
          ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
          take: 31,
          select,
        })
      : Promise.resolve([]),
  ]);
  const hasMore = rows.length > 30;
  const courses = rows.slice(0, 30);
  return NextResponse.json({
    currentCourse,
    courses,
    nextCursor: hasMore ? courses.at(-1)?.id ?? null : null,
  }, { headers: { "Cache-Control": "private, no-store" } });
}
