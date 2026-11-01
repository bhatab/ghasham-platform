"use server";

import { randomUUID } from "crypto";
import { revalidatePath } from "next/cache";

import { getAdminActor } from "@/lib/admin";
import { logEvent } from "@/lib/logger";
import prisma from "@/lib/prisma";

export async function adjustCompetitionPoints(
  formData: FormData,
): Promise<void> {
  const guard = await getAdminActor({ permission: "USERS_EDIT" });
  if (!guard) return;
  const userId = String(formData.get("userId") ?? "");
  const courseId = String(formData.get("courseId") ?? "");
  const raw = Number.parseInt(String(formData.get("points") ?? "0"), 10);
  const mode = String(formData.get("mode") ?? "add");
  const reason = String(formData.get("reason") ?? "")
    .trim()
    .slice(0, 240);
  if (!userId || !courseId || !Number.isFinite(raw) || raw <= 0) return;
  const user = await prisma.user.findFirst({
    where: { id: userId, isAdmin: false, permissions: "0" },
    select: { id: true },
  });
  if (!user) return;
  const capped = Math.min(100_000, raw);
  let value = capped;
  if (mode === "remove") {
    const current = await prisma.studentXpEvent.aggregate({
      where: { userId, courseId },
      _sum: { xp: true },
    });
    const currentXp = Math.max(0, current._sum.xp ?? 0);
    if (!currentXp) return;
    value = -Math.min(capped, currentXp);
  }
  await prisma.studentXpEvent.create({
    data: {
      userId,
      courseId,
      sourceType: "admin_adjustment",
      sourceId: `admin:${randomUUID()}`,
      xp: value,
      metadata: { actorId: guard.user.id, reason: reason || null, mode },
    },
  });
  await logEvent("ADMIN_COMPETITION_ADJUST_POINTS", {
    actorId: guard.user.id,
    targetId: userId,
    points: value,
    reason: reason || null,
  });
  revalidatePath(`/admin/courses/${courseId}/competition`);
  revalidatePath("/competition");
}

export async function setCompetitionBan(formData: FormData): Promise<void> {
  const guard = await getAdminActor({ permission: "USERS_EDIT" });
  if (!guard) return;
  const userId = String(formData.get("userId") ?? "");
  const courseId = String(formData.get("courseId") ?? "");
  const banned = String(formData.get("banned") ?? "") === "true";
  if (!userId || !courseId) return;
  const result = await prisma.user.updateMany({
    where: { id: userId, isAdmin: false, permissions: "0" },
    data: { competitionBanned: banned },
  });
  if (!result.count) return;
  await logEvent("ADMIN_COMPETITION_BAN_CHANGED", {
    actorId: guard.user.id,
    targetId: userId,
    banned,
  });
  revalidatePath(`/admin/courses/${courseId}/competition`);
  revalidatePath("/competition");
}

export async function resetCompetitionSeason(
  formData: FormData,
): Promise<void> {
  const guard = await getAdminActor({ permission: "SETTINGS_EDIT" });
  if (!guard || String(formData.get("confirmation") ?? "") !== "RESET") return;
  const courseId = String(formData.get("courseId") ?? "");
  if (!courseId) return;
  const result = await prisma.studentXpEvent.deleteMany({
    where: { courseId },
  });
  await logEvent("ADMIN_COMPETITION_RESET_SEASON", {
    actorId: guard.user.id,
    deletedXpEvents: result.count,
  });
  revalidatePath(`/admin/courses/${courseId}/competition`);
  revalidatePath("/competition");
}
