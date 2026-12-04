"use server";

import { revalidatePath } from "next/cache";
import { requireAdminUser } from "@/lib/admin";
import prisma from "@/lib/prisma";

export async function createAppNotification(formData: FormData) {
  await requireAdminUser({ isRootAdmin: true });
  const titleAr = String(formData.get("titleAr") ?? "").trim().slice(0, 180);
  const titleEn = String(formData.get("titleEn") ?? "").trim().slice(0, 180);
  const bodyAr = String(formData.get("bodyAr") ?? "").trim().slice(0, 5000);
  const bodyEn = String(formData.get("bodyEn") ?? "").trim().slice(0, 5000);
  const targetValue = String(formData.get("targetUserId") ?? "all");
  const scheduledValue = String(formData.get("scheduledAt") ?? "").trim();
  if (!titleAr || !titleEn || !bodyAr || !bodyEn) return false;
  const targetUserId = targetValue === "all" ? null : targetValue;
  if (targetUserId && !(await prisma.user.findFirst({ where: { id: targetUserId, isActive: true, isAdmin: false, permissions: "0", deletionScheduledFor: null }, select: { id: true } }))) return false;
  const scheduledAt = scheduledValue ? new Date(`${scheduledValue}:00+03:00`) : new Date();
  if (!Number.isFinite(scheduledAt.getTime())) return false;
  await prisma.appNotification.create({ data: { titleAr, titleEn, bodyAr, bodyEn, targetUserId, scheduledAt } });
  revalidatePath("/admin/notifications");
  return true;
}
