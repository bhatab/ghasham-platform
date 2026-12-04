import "server-only";

import prisma from "@/lib/prisma";
import { isCatalogFeatureKey } from "@/lib/feature-flag-catalog";
import { decideFeatureFlag, type FeatureFlagDecision } from "@/lib/feature-flags-core";

const DEFAULT_ENABLED: FeatureFlagDecision = { enabled: true, variant: null };
const DISABLED: FeatureFlagDecision = { enabled: false, variant: null };

export async function getFeatureFlagDecision(key: string, userId: string | null): Promise<FeatureFlagDecision> {
  const normalizedKey = key.trim().toLowerCase();
  if (!/^[a-z][a-z0-9._-]{1,79}$/u.test(normalizedKey)) return DISABLED;
  const flag = await prisma.featureFlag.findUnique({ where: { key: normalizedKey }, select: { key: true, status: true, betaPercent: true, variantAPercent: true } });
  if (flag) return decideFeatureFlag(flag, userId);
  return isCatalogFeatureKey(normalizedKey) ? DEFAULT_ENABLED : DISABLED;
}
