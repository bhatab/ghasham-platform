import "server-only";

import prisma from "@/lib/prisma";
import { decideFeatureFlag, type FeatureFlagDecision } from "@/lib/feature-flags-core";

const DISABLED: FeatureFlagDecision = { enabled: false, variant: null };

export async function getFeatureFlagDecision(key: string, userId: string | null): Promise<FeatureFlagDecision> {
  const normalizedKey = key.trim().toLowerCase();
  if (!/^[a-z][a-z0-9._-]{1,79}$/u.test(normalizedKey)) return DISABLED;

  const flag = await prisma.featureFlag.findUnique({
    where: { key: normalizedKey },
    select: { key: true, status: true, betaPercent: true, variantAPercent: true },
  });
  return flag ? decideFeatureFlag(flag, userId) : DISABLED;
}
