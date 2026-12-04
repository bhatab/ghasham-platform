import type { BookSubject, Prisma } from "@/app/generated/prisma/client";
import prisma from "@/lib/prisma";
import { uniqueTeacherScopes, type TeacherScope } from "@/lib/teacher-scopes";

export type { TeacherScope } from "@/lib/teacher-scopes";

export const activeTeacherAssignment = (phone: string) => ({
  phone,
  isActive: true,
  subject: { not: null },
  course: { isActive: true },
}) satisfies Prisma.InstructorWhereInput;

export async function hasTeacherAssignment(phone: string) {
  return Boolean(await prisma.instructor.findFirst({
    where: activeTeacherAssignment(phone),
    select: { id: true },
  }));
}

export async function hasTeacherScope(phone: string, courseId: string, subject: BookSubject) {
  return Boolean(await prisma.instructor.findFirst({
    where: { ...activeTeacherAssignment(phone), courseId, subject },
    select: { id: true },
  }));
}

export async function getTeacherScopes(phone: string): Promise<TeacherScope[]> {
  const rows = await prisma.instructor.findMany({
    where: activeTeacherAssignment(phone),
    select: { courseId: true, subject: true, course: { select: { shortCode: true } } },
    orderBy: [{ course: { shortCode: "desc" } }, { subject: "asc" }],
  });
  return uniqueTeacherScopes(rows);
}
