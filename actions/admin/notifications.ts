"use server";

import { revalidatePath } from "next/cache";
import { parseRiyadhSchedule } from "@/features/notifications/model/riyadh-schedule";
import { requireAdminUser } from "@/lib/admin";
import prisma from "@/lib/prisma";

export type CreateNotificationResult =
  | { ok: true; mode: "immediate" | "scheduled" }
  | { ok: false; error: "INVALID_CONTENT" | "INVALID_TARGET" | "INVALID_SCHEDULE" | "PAST_SCHEDULE" | "SAVE_FAILED" };

export async function createAppNotification(formData: FormData): Promise<CreateNotificationResult> {
  await requireAdminUser({ isRootAdmin: true });
  const titleAr = String(formData.get("titleAr") ?? "").trim();
  const titleEn = String(formData.get("titleEn") ?? "").trim();
  const bodyAr = String(formData.get("bodyAr") ?? "").trim();
  const bodyEn = String(formData.get("bodyEn") ?? "").trim();
  const targetValue = String(formData.get("targetUserId") ?? "all");
  if (!titleAr || !titleEn || !bodyAr || !bodyEn || titleAr.length > 180 || titleEn.length > 180 || bodyAr.length > 5000 || bodyEn.length > 5000) return { ok: false, error: "INVALID_CONTENT" };
  const targetUserId = targetValue === "all" ? null : targetValue;
  if (targetUserId && !(await prisma.user.findFirst({ where: { id: targetUserId, isActive: true, isAdmin: false, permissions: "0", deletionScheduledFor: null }, select: { id: true } }))) return { ok: false, error: "INVALID_TARGET" };
  const schedule = parseRiyadhSchedule(String(formData.get("scheduleDate") ?? ""), String(formData.get("scheduleHour") ?? ""), String(formData.get("scheduleMinute") ?? ""));
  if (!schedule.ok) return { ok: false, error: schedule.error };
  try {
    await prisma.appNotification.create({ data: { titleAr, titleEn, bodyAr, bodyEn, targetUserId, scheduledAt: schedule.scheduledAt } });
  } catch (error) {
    console.error("[ghasham] Notification save failed", { type: error instanceof Error ? error.name : "unknown" });
    return { ok: false, error: "SAVE_FAILED" };
  }
  revalidatePath("/admin/notifications");
  return { ok: true, mode: schedule.mode };
}
