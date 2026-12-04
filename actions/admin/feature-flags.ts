"use server";

import { revalidatePath } from "next/cache";

import { getAdminActor } from "@/lib/admin";
import { logEvent } from "@/lib/logger";
import { isCatalogFeatureKey } from "@/lib/feature-flag-catalog";
import prisma from "@/lib/prisma";

export async function saveFeatureFlag(formData: FormData): Promise<void> {
  const guard = await getAdminActor({ permission: "SETTINGS_EDIT" });
  if (!guard) return;

  const key = String(formData.get("key") ?? "").trim().toLowerCase();
  const name = String(formData.get("name") ?? "").trim().slice(0, 120);
  const description = String(formData.get("description") ?? "").trim().slice(0, 500);
  const statusValue = String(formData.get("status") ?? "OFF");
  const betaPercent = Number(formData.get("betaPercent") ?? 0);
  const variantAPercent = Number(formData.get("variantAPercent") ?? 50);
  const id = String(formData.get("id") ?? "").trim();
  const status = statusValue === "ON" || statusValue === "BETA" ? statusValue : statusValue === "OFF" ? "OFF" : null;

  if (!isCatalogFeatureKey(key) || !/^[a-z][a-z0-9._-]{1,79}$/u.test(key) || !name || !status
    || !Number.isInteger(betaPercent) || betaPercent < 0 || betaPercent > 100
    || !Number.isInteger(variantAPercent) || variantAPercent < 0 || variantAPercent > 100) {
    return;
  }

  try {
    await prisma.featureFlag.upsert({
      where: { key },
      create: { key, name, description: description || null, status, betaPercent, variantAPercent, updatedById: guard.user.id },
      update: { name, description: description || null, status, betaPercent, variantAPercent, updatedById: guard.user.id },
    });
  } catch {
    return;
  }

  await logEvent(id ? "ADMIN_UPDATE_FEATURE_FLAG" : "ADMIN_SAVE_FEATURE_FLAG", {
    actorId: guard.user.id, key, status, betaPercent, variantAPercent,
  });
  revalidatePath("/admin/settings/features");
}
