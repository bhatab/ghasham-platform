import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

import { completeAiChat, getAiAssistantIdentity, getAiProviderConfig, type AiChatContentPart, type AiChatMessage } from "@/lib/ai/provider";
import { buildStudyAssistantSystemPrompt } from "@/lib/ai/profiles/study-assistant";
import { completionTokenCounts, estimateAiTokens, getAiGovernanceSettings, recordAiUsage, reserveAiTokens, settleAiTokens } from "@/lib/ai/governance";
import { getCurrentUser } from "@/lib/auth";
import { getSelectedCourse } from "@/lib/courses";
import { aiAccountDailyRateLimit, aiAccountRateLimit, toolsAiDailyRateLimit, toolsAiIpRateLimit, toolsAiRateLimit } from "@/lib/ratelimit";
import { readClientIp } from "@/lib/security/client-ip";

const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_IMAGE_BYTES = 1_250_000;
const MAX_HISTORY = 6;

function detectedImageType(bytes: Buffer) {
  if (bytes.length >= 3 && bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "image/jpeg";
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "image/png";
  if (bytes.length >= 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  return null;
}

function cleanText(value: unknown, max: number) {
  return String(value ?? "").normalize("NFKC").replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

function parseHistory(raw: FormDataEntryValue | null): AiChatMessage[] {
  if (typeof raw !== "string" || raw.length > 9000) return [] as { role: "user" | "assistant"; content: string }[];
  try {
    const data = JSON.parse(raw) as unknown;
    if (!Array.isArray(data)) return [];
    return data.slice(-MAX_HISTORY).flatMap<AiChatMessage>((entry) => {
      if (!entry || typeof entry !== "object") return [];
      const role = (entry as { role?: unknown }).role;
      const content = cleanText((entry as { content?: unknown }).content, 900);
      return (role === "user" || role === "assistant") && content ? [{ role, content }] : [];
    });
  } catch { return []; }
}

function normalizedHost(value: string | null | undefined) {
  return (value || "").split(",")[0]?.trim().toLowerCase().replace(/\.$/, "") || "";
}

function configuredOriginHosts() {
  return (process.env.NEXT_ALLOWED_DEV_ORIGINS ?? "").split(",").map((value) => value.trim()).filter(Boolean).map((value) => {
    try { return normalizedHost(value.includes("://") ? new URL(value).host : value); }
    catch { return ""; }
  }).filter(Boolean);
}

function sameOrigin(request: NextRequest) {
  const fetchSite = request.headers.get("sec-fetch-site")?.toLowerCase();
  if (fetchSite === "cross-site") return false;
  if (fetchSite === "same-origin") return true;
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    const originHost = normalizedHost(new URL(origin).host);
    const acceptedHosts = new Set([
      normalizedHost(request.headers.get("x-forwarded-host")),
      normalizedHost(request.headers.get("host")),
      normalizedHost(request.nextUrl.host),
      ...configuredOriginHosts(),
    ].filter(Boolean));
    return acceptedHosts.has(originHost);
  } catch { return false; }
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "INVALID_ORIGIN" }, { status: 403 });
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > 1_700_000) return NextResponse.json({ error: "PAYLOAD_TOO_LARGE" }, { status: 413 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  if (user.aiBlocked) return NextResponse.json({ error: "AI_DISABLED" }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const { selectedCourse } = await getSelectedCourse(user);
  if (!selectedCourse) return NextResponse.json({ error: "NO_ACTIVE_COURSE" }, { status: 403 });
  const governance = await getAiGovernanceSettings();
  if (!governance.enabled) return NextResponse.json({ error: "AI_DISABLED" }, { status: 503, headers: { "Cache-Control": "no-store" } });

  const ip = readClientIp(request.headers) ?? "unknown";
  const [accountBurst, accountDaily, burst, daily, ipLimit] = await Promise.all([
    aiAccountRateLimit.limit(user.id),
    aiAccountDailyRateLimit.limit(user.id),
    toolsAiRateLimit.limit(user.id),
    toolsAiDailyRateLimit.limit(user.id),
    toolsAiIpRateLimit.limit(ip),
  ]);
  if (!accountBurst.success || !accountDaily.success || !burst.success || !daily.success || !ipLimit.success) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429, headers: { "Retry-After": "60" } });

  let providerConfig;
  try { providerConfig = getAiProviderConfig("tools"); }
  catch { return NextResponse.json({ error: "AI_NOT_CONFIGURED" }, { status: 503 }); }
  if (!providerConfig) return NextResponse.json({ error: "AI_NOT_CONFIGURED" }, { status: 503 });
  const form = await request.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 422 });
  const message = cleanText(form.get("message"), 900);
  if (!message) return NextResponse.json({ error: "INVALID_MESSAGE" }, { status: 422 });
  const history = parseHistory(form.get("history"));
  const image = form.get("image");

  let imagePart: AiChatContentPart | null = null;
  if (image instanceof File && image.size > 0) {
    if (!IMAGE_TYPES.has(image.type) || image.size > MAX_IMAGE_BYTES) return NextResponse.json({ error: "IMAGE_TOO_LARGE" }, { status: 413 });
    const bytes = Buffer.from(await image.arrayBuffer());
    if (detectedImageType(bytes) !== image.type) return NextResponse.json({ error: "INVALID_IMAGE" }, { status: 422 });
    const base64 = bytes.toString("base64");
    imagePart = { type: "image_url", image_url: { url: `data:${image.type};base64,${base64}`, detail: "low" } };
  }

  const identity = getAiAssistantIdentity();
  const assistantName = user.preferredLocale.toLowerCase().startsWith("en") ? identity.en : identity.ar;
  const system = buildStudyAssistantSystemPrompt(assistantName);

  const messages: AiChatMessage[] = [
    { role: "system", content: system },
    ...history,
    {
      role: "user",
      content: imagePart ? [{ type: "text", text: message }, imagePart] : message,
    },
  ];

  const maxOutputTokens = Math.min(governance.maxOutputTokens, 280);
  const promptEstimate = estimateAiTokens(messages);
  if (promptEstimate + maxOutputTokens > governance.maxContextTokens) return NextResponse.json({ error: "AI_CONTEXT_LIMIT" }, { status: 413 });
  let reservation;
  try { reservation = await reserveAiTokens(user.id, promptEstimate + maxOutputTokens, governance); }
  catch (error) {
    if (error instanceof Error && error.message.includes("MONTHLY_LIMIT")) return NextResponse.json({ error: "AI_LIMIT_REACHED" }, { status: 429 });
    return NextResponse.json({ error: "AI_LIMIT_SERVICE_UNAVAILABLE" }, { status: 503 });
  }

  const requestId = randomUUID();
  const startedAt = Date.now();
  try {
    const completion = await completeAiChat({ messages, safetyUserId: user.id, feature: "tools", maxOutputTokens, temperature: 0.2, signal: request.signal });
    const counts = completionTokenCounts(completion, promptEstimate);
    await settleAiTokens(reservation, counts.totalTokens).catch((error) => console.error("[ai-governance] token settlement failed", error instanceof Error ? error.message : error));
    await recordAiUsage({ requestId, userId: user.id, feature: "tools", provider: completion.provider, model: completion.model, status: "success", ...counts, latencyMs: Date.now() - startedAt });
    return NextResponse.json({ reply: completion.text, remaining: Math.min(burst.remaining, daily.remaining), remainingMonthlyTokens: reservation.remainingUserTokens }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const aborted = request.signal.aborted || (error instanceof Error && error.name === "AbortError");
    await settleAiTokens(reservation, aborted ? promptEstimate : 0).catch((settleError) => console.error("[ai-governance] token settlement failed", settleError instanceof Error ? settleError.message : settleError));
    await recordAiUsage({ requestId, userId: user.id, feature: "tools", provider: providerConfig.provider, model: providerConfig.model, status: aborted ? "aborted" : "failed", promptTokens: aborted ? promptEstimate : 0, totalTokens: aborted ? promptEstimate : 0, estimatedUsage: aborted, latencyMs: Date.now() - startedAt });
    if (aborted) return new Response(null, { status: 499 });
    const code = error instanceof Error ? error.message : "AI_UPSTREAM";
    return NextResponse.json({ error: code === "AI_NOT_CONFIGURED" ? code : "AI_UPSTREAM" }, { status: code === "AI_NOT_CONFIGURED" ? 503 : 502 });
  }
}
