import { createHash } from "node:crypto";

export type FeatureFlagMode = "OFF" | "ON" | "BETA";
export type FeatureFlagVariant = "A" | "B" | null;

export type FeatureFlagConfig = {
  key: string;
  status: FeatureFlagMode;
  betaPercent: number;
  variantAPercent: number;
};

export type FeatureFlagDecision = {
  enabled: boolean;
  variant: FeatureFlagVariant;
};

function bucket(key: string, userId: string): number {
  const digest = createHash("sha256").update(`${key}:${userId}`).digest();
  return digest.readUInt32BE(0) % 10_000;
}

export function decideFeatureFlag(config: FeatureFlagConfig, userId: string | null): FeatureFlagDecision {
  if (config.status === "OFF") return { enabled: false, variant: null };
  if (config.status === "ON") return { enabled: true, variant: null };
  if (!userId) return { enabled: false, variant: null };

  const betaLimit = Math.max(0, Math.min(100, Math.trunc(config.betaPercent))) * 100;
  if (bucket(`${config.key}:beta`, userId) >= betaLimit) return { enabled: false, variant: null };

  const variantALimit = Math.max(0, Math.min(100, Math.trunc(config.variantAPercent))) * 100;
  const variant: FeatureFlagVariant = bucket(`${config.key}:variant`, userId) < variantALimit ? "A" : "B";
  return { enabled: true, variant };
}
