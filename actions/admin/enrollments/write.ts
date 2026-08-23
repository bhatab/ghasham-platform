"use server";

import { revalidatePath } from "next/cache";

import { getAdminCourseActor } from "@/lib/admin";
import { logEvent } from "@/lib/logger";
import prisma from "@/lib/prisma";
import { normalizePhoneFromFormData } from "@/lib/phone";

export async function grantCourseEnrollment(formData: FormData): Promise<void> {
  const courseId = String(formData.get("courseId") ?? "");
  const guard = courseId ? await getAdminCourseActor(courseId, { permission: "ENROLLMENTS_EDIT" }) : null;
  if (!guard) return;
  const phone = normalizePhoneFromFormData(formData);
  if (!courseId || !phone) return;

  const [course, student] = await Promise.all([
    prisma.availableCourses.findUnique({ where: { id: courseId }, select: { id: true } }),
    prisma.user.findFirst({ where: { phone, isAdmin: false, permissions: "0" }, select: { id: true } }),
  ]);
  if (!course || !student) return;

  await prisma.activatedCourses.upsert({
    where: { userId_courseId: { userId: student.id, courseId } },
    create: { userId: student.id, courseId, isActive: true },
    update: { isActive: true, activatedAt: new Date() },
  });
  await logEvent("ADMIN_GRANT_ENROLLMENT", { actorId: guard.user.id, targetId: student.id, courseId });
  revalidatePath(`/admin/courses/${courseId}`);
  revalidatePath(`/admin/courses/${courseId}/students`);
  revalidatePath("/my-content");
  revalidatePath("/books");
}

export async function setCourseEnrollmentActive(formData: FormData): Promise<void> {
  const enrollmentId = String(formData.get("enrollmentId") ?? "");
  const courseId = String(formData.get("courseId") ?? "");
  const guard = courseId ? await getAdminCourseActor(courseId, { permission: "ENROLLMENTS_EDIT" }) : null;
  if (!guard) return;
  const isActive = formData.get("isActive") === "true";
  if (!enrollmentId || !courseId) return;

  const result = await prisma.activatedCourses.updateMany({
    where: { id: enrollmentId, courseId, user: { isAdmin: false, permissions: "0" } },
    data: { isActive },
  });
  if (result.count === 0) return;

  await logEvent("ADMIN_UPDATE_ENROLLMENT", { actorId: guard.user.id, enrollmentId, courseId, isActive });
  revalidatePath(`/admin/courses/${courseId}`);
  revalidatePath(`/admin/courses/${courseId}/students`);
  revalidatePath("/my-content");
  revalidatePath("/books");
}
