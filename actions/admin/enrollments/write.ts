"use server";

import { revalidatePath } from "next/cache";

import { getAdminActor, getAdminCourseActor } from "@/lib/admin";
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
  if (!guard || !enrollmentId || !courseId) return;
  const isActive = formData.get("isActive") === "true";
  const enrollment = await prisma.activatedCourses.findFirst({
    where: { id: enrollmentId, courseId, user: { isAdmin: false, permissions: "0" } },
    select: { id: true, userId: true },
  });
  if (!enrollment) return;

  if (isActive) {
    await prisma.activatedCourses.update({ where: { id: enrollment.id }, data: { isActive: true, activatedAt: new Date() } });
  } else {
    // Revoking access means the student is no longer enrolled/purchased for this course.
    await prisma.activatedCourses.delete({ where: { id: enrollment.id } });
  }

  await logEvent(isActive ? "ADMIN_RESTORE_ENROLLMENT" : "ADMIN_REVOKE_ENROLLMENT", { actorId: guard.user.id, targetId: enrollment.userId, enrollmentId, courseId });
  revalidatePath(`/admin/courses/${courseId}`);
  revalidatePath(`/admin/courses/${courseId}/students`);
  revalidatePath(`/admin/students/${enrollment.userId}`);
  revalidatePath("/my-content");
  revalidatePath("/books");
}

export async function setCourseQuestionPermission(formData: FormData): Promise<void> {
  const enrollmentId = String(formData.get("enrollmentId") ?? "");
  const courseId = String(formData.get("courseId") ?? "");
  const guard = courseId ? await getAdminCourseActor(courseId, { permission: "ENROLLMENTS_EDIT" }) : null;
  if (!guard || !enrollmentId || !courseId) return;
  const canSubmitQuestions = String(formData.get("canSubmitQuestions") ?? "") === "true";
  const result = await prisma.activatedCourses.updateMany({
    where: { id: enrollmentId, courseId, user: { isAdmin: false, permissions: "0" } },
    data: { canSubmitQuestions },
  });
  if (!result.count) return;
  await logEvent("ADMIN_UPDATE_QUESTION_PERMISSION", { actorId: guard.user.id, enrollmentId, courseId, canSubmitQuestions });
  revalidatePath(`/admin/courses/${courseId}/students`);
  revalidatePath(`/admin/courses/${courseId}/questions`);
}

export async function setStudentQuestionPermissionAllCourses(formData: FormData): Promise<void> {
  const userId = String(formData.get("userId") ?? "");
  const canSubmitQuestions = String(formData.get("canSubmitQuestions") ?? "") === "true";
  const guard = await getAdminActor({ permission: "USERS_EDIT" });
  if (!guard || !userId) return;

  const scopedCourseIds = guard.user.isAdmin ? null : (await prisma.activatedCourses.findMany({
    where: { userId: guard.user.id, isActive: true },
    select: { courseId: true },
  })).map((row) => row.courseId);
  if (scopedCourseIds && scopedCourseIds.length === 0) return;
  const result = await prisma.activatedCourses.updateMany({
    where: { userId, user: { isAdmin: false, permissions: "0" }, ...(scopedCourseIds ? { courseId: { in: scopedCourseIds } } : {}) },
    data: { canSubmitQuestions },
  });
  if (!result.count) return;
  await logEvent("ADMIN_UPDATE_STUDENT_QUESTION_PERMISSION", { actorId: guard.user.id, targetId: userId, canSubmitQuestions, affectedCourses: result.count });
  revalidatePath(`/admin/students/${userId}`);
  revalidatePath("/admin/students");
}
