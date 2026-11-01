"use server";

import { revalidatePath } from "next/cache";

import { getAdminActor } from "@/lib/admin";
import { logEvent } from "@/lib/logger";
import prisma from "@/lib/prisma";
import { redisClient } from "@/lib/redis";

async function clearSallaCache() {
  await redisClient.del("salla:access_token").catch(() => undefined);
}

export async function promotePendingSalla(): Promise<void> {
  const guard = await getAdminActor({ permission: "SETTINGS_EDIT" });
  if (!guard) return;
  const pending = await prisma.apiTokens.findUnique({ where: { service: "salla_pending" } });
  if (!pending) return;
  await prisma.$transaction(async (tx) => {
    await tx.apiTokens.upsert({
      where: { service: "salla" },
      create: { service: "salla", accessToken: pending.accessToken, refreshToken: pending.refreshToken, expiresAt: pending.expiresAt },
      update: { accessToken: pending.accessToken, refreshToken: pending.refreshToken, expiresAt: pending.expiresAt },
    });
    await tx.apiTokens.delete({ where: { service: "salla_pending" } });
  });
  await clearSallaCache();
  await logEvent("ADMIN_REPLACE_SALLA_CONNECTION", { actorId: guard.user.id });
  revalidatePath("/admin/settings");
}

export async function deleteSallaConnection(formData: FormData): Promise<void> {
  const guard = await getAdminActor({ permission: "SETTINGS_EDIT" });
  if (!guard) return;
  const target = String(formData.get("target") ?? "");
  const service = target === "pending" ? "salla_pending" : target === "current" ? "salla" : null;
  if (!service) return;
  await prisma.apiTokens.deleteMany({ where: { service } });
  if (service === "salla") await clearSallaCache();
  await logEvent("ADMIN_DELETE_SALLA_CONNECTION", { actorId: guard.user.id, target });
  revalidatePath("/admin/settings");
}
