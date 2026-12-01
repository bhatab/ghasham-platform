"use server";

import { revalidatePath } from "next/cache";

import { getAdminActor } from "@/lib/admin";
import { logEvent } from "@/lib/logger";
import prisma from "@/lib/prisma";

export async function setGlobalAiEnabled(formData: FormData) {
  const actor = await getAdminActor({ permission: "SETTINGS_EDIT" });
  if (!actor) return;
  const enabled = formData.get("enabled") === "true";
  await prisma.aiGovernanceSettings.upsert({
    where: { id: "global" },
    create: { id: "global", enabled, updatedById: actor.user.id },
    update: { enabled, updatedById: actor.user.id },
  });
  await logEvent("ADMIN_UPDATE_AI_GOVERNANCE", { actorId: actor.user.id, enabled });
  revalidatePath("/admin/ai");
  revalidatePath("/api/ai/status");
}

export async function setStudentAiBlocked(formData: FormData) {
  const actor = await getAdminActor({ permission: "SETTINGS_EDIT" });
  if (!actor) return;
  const userId = String(formData.get("userId") ?? "").trim();
  if (!userId || userId.length > 191) return;
  const aiBlocked = formData.get("blocked") === "true";
  const result = await prisma.user.updateMany({ where: { id: userId, isAdmin: false }, data: { aiBlocked } });
  if (result.count !== 1) return;
  await logEvent("ADMIN_UPDATE_STUDENT_AI_ACCESS", { actorId: actor.user.id, studentId: userId, aiBlocked });
  revalidatePath("/admin/ai");
  revalidatePath("/api/ai/status");
}
