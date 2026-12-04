import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import prisma from "@/lib/prisma";

export async function GET(_: Request, { params }: { params: Promise<{ presentationId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new NextResponse(null, { status: 404 });
  const [account, banned] = await Promise.all([
    prisma.user.findUnique({ where: { id: user.id }, select: { isActive: true } }),
    prisma.bannedUsers.findUnique({ where: { phone: user.phone }, select: { id: true } }),
  ]);
  if (!account?.isActive || banned) return new NextResponse(null, { status: 404 });
  const { presentationId } = await params;
  const item = await prisma.lessonPresentation.findUnique({
    where: { id: presentationId },
    select: {
      id: true,
      title: true,
      fileName: true,
      fileData: true,
      lesson: {
        select: {
          section: {
            select: {
              curriculum: {
                select: { courseId: true, subject: true, course: { select: { isActive: true } } },
              },
            },
          },
        },
      },
    },
  });
  if (!item?.lesson.section.curriculum.course.isActive) return new NextResponse(null, { status: 404 });
  const assignment = await prisma.instructor.findFirst({ where: { phone: user.phone, courseId: item.lesson.section.curriculum.courseId, subject: item.lesson.section.curriculum.subject, isActive: true }, select: { id: true } });
  if (!assignment) return new NextResponse(null, { status: 404 });
  const safeName = item.fileName.replace(/[\r\n"\\]/g, "_");
  return new NextResponse(item.fileData, { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${safeName}"; filename*=UTF-8''${encodeURIComponent(item.title)}.pdf`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}
