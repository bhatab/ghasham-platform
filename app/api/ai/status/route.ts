import { NextResponse } from "next/server";

import { getAiGovernanceSettings } from "@/lib/ai/governance";
import { getAiProviderConfig } from "@/lib/ai/provider";
import { getCurrentUser } from "@/lib/auth";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const settings = await getAiGovernanceSettings();
  let providerConfigured = false;
  try { providerConfigured = Boolean(getAiProviderConfig("tools") && getAiProviderConfig("test_coach")); } catch { providerConfigured = false; }
  return NextResponse.json({
    enabled: settings.enabled && providerConfigured && !user.aiBlocked,
  }, { headers: { "Cache-Control": "no-store" } });
}
