import "server-only";

import { createHash } from "node:crypto";

export type AiProviderName = "openai" | "deepseek" | "groq" | "gemini" | "openrouter" | "custom";

export type AiChatContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string; detail?: "low" | "high" | "auto" } };

export type AiChatMessage = {
  role: "system" | "user" | "assistant";
  content: string | AiChatContentPart[];
};

export type AiCompletionRequest = {
  messages: AiChatMessage[];
  safetyUserId: string;
  feature?: "tools" | "test_coach";
  maxOutputTokens?: number;
  temperature?: number;
  signal?: AbortSignal;
};

export type AiCompletionResult = {
  text: string;
  provider: AiProviderName;
  model: string;
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
    costUsd?: number;
  };
};

type ProviderConfig = {
  provider: AiProviderName;
  apiKey: string;
  baseUrl: string;
  model: string;
  fallbackModels: string[];
  timeoutMs: number;
};

const PROVIDER_DEFAULTS: Record<Exclude<AiProviderName, "custom">, { baseUrl: string; model: string; keyEnv: string }> = {
  openai: {
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-5.6",
    keyEnv: "OPENAI_API_KEY",
  },
  deepseek: {
    baseUrl: "https://api.deepseek.com",
    model: "deepseek-v4-flash",
    keyEnv: "DEEPSEEK_API_KEY",
  },
  groq: {
    baseUrl: "https://api.groq.com/openai/v1",
    model: "openai/gpt-oss-20b",
    keyEnv: "GROQ_API_KEY",
  },
  gemini: {
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    model: "gemini-3.7-flash",
    keyEnv: "GEMINI_API_KEY",
  },
  openrouter: {
    baseUrl: "https://openrouter.ai/api/v1",
    model: "openrouter/auto",
    keyEnv: "OPENROUTER_API_KEY",
  },
};

function envText(name: string) {
  return process.env[name]?.trim() || "";
}

function parseProvider(value: string): AiProviderName {
  const normalized = value.trim().toLowerCase();
  if (normalized === "deepseek" || normalized === "groq" || normalized === "gemini" || normalized === "openrouter" || normalized === "custom") {
    return normalized;
  }
  return "openai";
}

function normalizeBaseUrl(value: string) {
  const trimmed = value.trim().replace(/\/+$/, "");
  const url = new URL(trimmed);
  if (url.protocol !== "https:" && process.env.NODE_ENV === "production") {
    throw new Error("AI_BASE_URL must use HTTPS in production");
  }
  return url.toString().replace(/\/$/, "");
}

function configuredKey(provider: AiProviderName) {
  const shared = envText("AI_API_KEY");
  if (shared) return shared;
  if (provider === "custom") return "";
  return envText(PROVIDER_DEFAULTS[provider].keyEnv);
}

export function getAiProviderConfig(feature?: AiCompletionRequest["feature"]): ProviderConfig | null {
  const provider = parseProvider(envText("AI_PROVIDER") || "openrouter");
  const apiKey = configuredKey(provider);
  if (!apiKey) return null;

  const defaults = provider === "custom" ? null : PROVIDER_DEFAULTS[provider];
  const baseUrlRaw = envText("AI_BASE_URL") || defaults?.baseUrl || "";
  if (!baseUrlRaw) throw new Error("AI_BASE_URL is required for AI_PROVIDER=custom");

  const featureKey = feature === "test_coach" ? "AI_MODEL_TEST_COACH" : feature === "tools" ? "AI_MODEL_TOOLS" : "";
  const model = (featureKey ? envText(featureKey) : "") || envText("AI_MODEL") || defaults?.model || "";
  if (!model) throw new Error("AI_MODEL is required for AI_PROVIDER=custom");

  const timeoutRaw = Number(envText("AI_REQUEST_TIMEOUT_MS") || 18_000);
  const timeoutMs = Number.isFinite(timeoutRaw) ? Math.min(30_000, Math.max(5_000, Math.trunc(timeoutRaw))) : 18_000;

  return {
    provider,
    apiKey,
    baseUrl: normalizeBaseUrl(baseUrlRaw),
    model,
    fallbackModels: provider === "openrouter"
      ? (envText(feature === "test_coach" ? "AI_FALLBACK_MODELS_TEST_COACH" : "AI_FALLBACK_MODELS_TOOLS") || envText("AI_FALLBACK_MODELS"))
          .split(",").map((item) => item.trim()).filter(Boolean).slice(0, 4)
      : [],
    timeoutMs,
  };
}

export function getAiRoutingInfo(feature: "tools" | "test_coach") {
  const provider = parseProvider(envText("AI_PROVIDER") || "openrouter");
  const defaults = provider === "custom" ? null : PROVIDER_DEFAULTS[provider];
  const featureModel = envText(feature === "test_coach" ? "AI_MODEL_TEST_COACH" : "AI_MODEL_TOOLS");
  const model = featureModel || envText("AI_MODEL") || defaults?.model || "custom";
  const fallbackModels = provider === "openrouter"
    ? (envText(feature === "test_coach" ? "AI_FALLBACK_MODELS_TEST_COACH" : "AI_FALLBACK_MODELS_TOOLS") || envText("AI_FALLBACK_MODELS"))
        .split(",").map((item) => item.trim()).filter(Boolean).slice(0, 4)
    : [];
  let configured = false;
  try { configured = Boolean(getAiProviderConfig(feature)); } catch { configured = false; }
  return { provider, model, fallbackModels, configured };
}

function assistantDisplayName(name: string, fallback: string) {
  const clean = (name || fallback)
    .normalize("NFKC")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 32);
  return clean || fallback;
}

export function getAiAssistantIdentity() {
  return {
    ar: assistantDisplayName(envText("AI_ASSISTANT_NAME_AR"), "سامي"),
    en: assistantDisplayName(envText("AI_ASSISTANT_NAME_EN"), "Sami"),
  };
}

function chatEndpoint(baseUrl: string) {
  return /\/chat\/completions$/i.test(baseUrl) ? baseUrl : `${baseUrl}/chat/completions`;
}

function safetyUserId(userId: string) {
  return createHash("sha256").update(`ghasham:ai:${userId}`).digest("hex").slice(0, 64);
}

function extractChatText(payload: unknown) {
  if (!payload || typeof payload !== "object") return null;
  const choices = (payload as { choices?: unknown }).choices;
  if (!Array.isArray(choices) || !choices.length) return null;
  const first = choices[0];
  if (!first || typeof first !== "object") return null;
  const message = (first as { message?: unknown }).message;
  if (!message || typeof message !== "object") return null;
  const content = (message as { content?: unknown }).content;
  return typeof content === "string" && content.trim() ? content.trim() : null;
}

function readUsage(payload: unknown): AiCompletionResult["usage"] | undefined {
  if (!payload || typeof payload !== "object") return undefined;
  const usage = (payload as { usage?: unknown }).usage;
  if (!usage || typeof usage !== "object") return undefined;
  const data = usage as Record<string, unknown>;
  const number = (value: unknown) => typeof value === "number" && Number.isFinite(value) ? value : undefined;
  return {
    promptTokens: number(data.prompt_tokens ?? data.input_tokens),
    completionTokens: number(data.completion_tokens ?? data.output_tokens),
    totalTokens: number(data.total_tokens),
    costUsd: number(data.cost) ?? (typeof data.cost_details === "object" && data.cost_details !== null
      ? number((data.cost_details as Record<string, unknown>).upstream_inference_cost)
      : undefined),
  };
}

function buildProviderBody(config: ProviderConfig, request: AiCompletionRequest) {
  const maxTokens = Math.min(4_096, Math.max(1, request.maxOutputTokens ?? 240));
  const body: Record<string, unknown> = {
    model: config.model,
    messages: request.messages,
    stream: false,
    temperature: Math.min(0.7, Math.max(0, request.temperature ?? 0.2)),
  };
  if (config.provider === "openrouter" && config.fallbackModels.length) body.models = [config.model, ...config.fallbackModels];

  if (config.provider === "openai") {
    body.max_completion_tokens = maxTokens;
    body.user = safetyUserId(request.safetyUserId);
  } else {
    body.max_tokens = maxTokens;
    if (config.provider === "openrouter") body.user = safetyUserId(request.safetyUserId);
  }

  // Gemini 3.x reasoning cannot be fully disabled. For this short tutoring flow,
  // AI_THINKING=false maps to the lowest supported effort so responses stay
  // concise and cost-conscious instead of silently using Gemini's default medium.
  if (config.provider === "gemini") {
    const explicitEffort = envText("AI_REASONING_EFFORT").toLowerCase();
    const allowedEfforts = new Set(["low", "medium", "high"]);
    body.reasoning_effort = allowedEfforts.has(explicitEffort)
      ? explicitEffort
      : envText("AI_THINKING").toLowerCase() === "true"
        ? "medium"
        : "low";
  }

  // DeepSeek V4 currently enables thinking by default. The tutor is intentionally
  // concise, so disable hidden reasoning unless the administrator opts in.
  if (config.provider === "deepseek" && envText("AI_THINKING").toLowerCase() !== "true") {
    body.thinking = { type: "disabled" };
    body.user_id = safetyUserId(request.safetyUserId);
  }

  return body;
}

export async function completeAiChat(request: AiCompletionRequest): Promise<AiCompletionResult> {
  const config = getAiProviderConfig(request.feature);
  if (!config) throw new Error("AI_NOT_CONFIGURED");

  const response = await fetch(chatEndpoint(config.baseUrl), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.apiKey}`,
      ...(config.provider === "openrouter" && envText("AI_OPENROUTER_SITE_URL")
        ? { "HTTP-Referer": envText("AI_OPENROUTER_SITE_URL") }
        : {}),
      ...(config.provider === "openrouter" && envText("AI_OPENROUTER_APP_NAME")
        ? { "X-Title": envText("AI_OPENROUTER_APP_NAME") }
        : {}),
    },
    body: JSON.stringify(buildProviderBody(config, request)),
    signal: request.signal ? AbortSignal.any([request.signal, AbortSignal.timeout(config.timeoutMs)]) : AbortSignal.timeout(config.timeoutMs),
    cache: "no-store",
  });

  if (!response.ok) {
    // Do not log upstream bodies: some providers can echo request details.
    console.warn(`[ai-provider:${config.provider}] upstream status ${response.status}`);
    throw new Error("AI_UPSTREAM");
  }

  const payload = await response.json() as unknown;
  const text = extractChatText(payload);
  if (!text) throw new Error("AI_EMPTY_RESPONSE");

  return {
    text,
    provider: config.provider,
    model: config.model,
    usage: readUsage(payload),
  };
}
