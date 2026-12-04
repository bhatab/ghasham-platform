import "server-only";
import { notFound } from "next/navigation";
import { getFeatureFlagDecision } from "@/lib/feature-flags";
export async function requireFeatureEnabled(key: string, userId: string | null) {
  const decision = await getFeatureFlagDecision(key, userId);
  if (!decision.enabled) notFound();
  return decision;
}
