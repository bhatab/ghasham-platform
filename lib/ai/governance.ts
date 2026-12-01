import "server-only";

import { randomUUID } from "node:crypto";

import type { Prisma } from "@/app/generated/prisma/client";
import type { AiChatMessage, AiCompletionResult } from "@/lib/ai/provider";
import prisma from "@/lib/prisma";

export type AiFeature = "tools" | "test_coach";

export const DEFAULT_AI_GOVERNANCE = {
  enabled: true,
  bannerEnabled: false,
  bannerMessageAr: "",
  bannerMessageEn: "",
  monthlyGlobalTokenLimit: 10_000_000,
  monthlyUserTokenLimit: 100_000,
  maxContextTokens: 12_000,
  maxOutputTokens: 320,
} as const;

export async function getAiGovernanceSettings() {
  const settings = await prisma.aiGovernanceSettings.findUnique({ where: { id: "global" } });
  return settings ?? { id: "global", ...DEFAULT_AI_GOVERNANCE, updatedById: null, createdAt: new Date(0), updatedAt: new Date(0) };
}

export function estimateAiTokens(messages: AiChatMessage[]) {
  let characters = 0;
  let imageParts = 0;
  for (const message of messages) {
    if (typeof message.content === "string") characters += message.content.length;
    else for (const part of message.content) {
      if (part.type === "text") characters += part.text.length;
      else imageParts += part.image_url.detail === "high" ? 4_000 : 1_200;
    }
  }
  // Arabic and mixed scripts can consume more tokens per character than English.
  return Math.ceil(characters / 2) + imageParts + messages.length * 8;
}

function monthStart(date = new Date()) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
}

async function ensureAllowanceRow(tx: Prisma.TransactionClient, scopeKey: string, periodStart: Date) {
  await tx.aiMonthlyUsage.upsert({
    where: { scopeKey_periodStart: { scopeKey, periodStart } },
    create: { id: randomUUID(), scopeKey, periodStart, usedTokens: 0 },
    update: {},
  });
}

export type AiReservation = {
  id: string;
  userScope: string;
  globalScope: "global";
  periodStart: Date;
  reservedTokens: number;
  remainingUserTokens: number;
  remainingGlobalTokens: number;
};

export async function reserveAiTokens(userId: string, requestedTokens: number, settings: Awaited<ReturnType<typeof getAiGovernanceSettings>>): Promise<AiReservation> {
  const tokens = Math.max(1, Math.ceil(requestedTokens));
  const periodStart = monthStart();
  const userScope = `user:${userId}`;
  const id = randomUUID();
  try {
    return await prisma.$transaction(async (tx) => {
      // Always lock the shared row first to keep concurrent transactions ordered.
      await ensureAllowanceRow(tx, "global", periodStart);
      await ensureAllowanceRow(tx, userScope, periodStart);
      const globalUpdated = await tx.$executeRaw`
        UPDATE ai_monthly_usage
        SET usedTokens = usedTokens + ${tokens}, updatedAt = CURRENT_TIMESTAMP(3)
        WHERE scopeKey = ${"global"} AND periodStart = ${periodStart}
          AND usedTokens + ${tokens} <= ${settings.monthlyGlobalTokenLimit}
      `;
      if (globalUpdated !== 1) throw new Error("AI_GLOBAL_MONTHLY_LIMIT");
      const userUpdated = await tx.$executeRaw`
        UPDATE ai_monthly_usage
        SET usedTokens = usedTokens + ${tokens}, updatedAt = CURRENT_TIMESTAMP(3)
        WHERE scopeKey = ${userScope} AND periodStart = ${periodStart}
          AND usedTokens + ${tokens} <= ${settings.monthlyUserTokenLimit}
      `;
      if (userUpdated !== 1) throw new Error("AI_USER_MONTHLY_LIMIT");
      await tx.aiTokenReservation.create({ data: { id, userScope, periodStart, reservedTokens: tokens } });
      return {
        id,
        userScope,
        globalScope: "global" as const,
        periodStart,
        reservedTokens: tokens,
        remainingUserTokens: Math.max(0, settings.monthlyUserTokenLimit - (await tx.aiMonthlyUsage.findUniqueOrThrow({ where: { scopeKey_periodStart: { scopeKey: userScope, periodStart } } })).usedTokens),
        remainingGlobalTokens: Math.max(0, settings.monthlyGlobalTokenLimit - (await tx.aiMonthlyUsage.findUniqueOrThrow({ where: { scopeKey_periodStart: { scopeKey: "global", periodStart } } })).usedTokens),
      };
    });
  } catch (error) {
    if (error instanceof Error && (error.message.includes("AI_GLOBAL_MONTHLY_LIMIT") || error.message.includes("AI_USER_MONTHLY_LIMIT"))) throw error;
    console.error("[ai-governance] token reservation failed", error instanceof Error ? error.message : error);
    throw new Error("AI_LIMIT_SERVICE_UNAVAILABLE");
  }
}

export async function settleAiTokens(reservation: AiReservation, actualTokens: number) {
  const actual = Math.ceil(Math.max(0, actualTokens));
  const delta = actual - reservation.reservedTokens;
  await prisma.$transaction(async (tx) => {
    const claimed = await tx.aiTokenReservation.updateMany({
      where: { id: reservation.id, settledAt: null },
      data: { actualTokens: actual, settledAt: new Date() },
    });
    if (claimed.count !== 1 || !delta) return;
    for (const scopeKey of [reservation.globalScope, reservation.userScope]) {
      await tx.$executeRaw`
        UPDATE ai_monthly_usage
        SET usedTokens = GREATEST(0, usedTokens + ${delta}), updatedAt = CURRENT_TIMESTAMP(3)
        WHERE scopeKey = ${scopeKey} AND periodStart = ${reservation.periodStart}
      `;
    }
  });
}

export function completionTokenCounts(completion: AiCompletionResult, promptEstimate: number) {
  const promptTokens = completion.usage?.promptTokens ?? promptEstimate;
  const completionTokens = completion.usage?.completionTokens ?? Math.ceil(completion.text.length / 2);
  return {
    promptTokens,
    completionTokens,
    totalTokens: completion.usage?.totalTokens ?? promptTokens + completionTokens,
    estimatedUsage: completion.usage?.promptTokens === undefined || completion.usage?.completionTokens === undefined,
    costUsd: completion.usage?.costUsd ?? estimateConfiguredCost(promptTokens, completionTokens),
  };
}

function estimateConfiguredCost(promptTokens: number, completionTokens: number) {
  const inputRaw = process.env.AI_INPUT_PRICE_PER_MILLION_USD?.trim();
  const outputRaw = process.env.AI_OUTPUT_PRICE_PER_MILLION_USD?.trim();
  if (!inputRaw || !outputRaw) return null;
  const inputRate = Number(inputRaw);
  const outputRate = Number(outputRaw);
  if (!Number.isFinite(inputRate) || !Number.isFinite(outputRate) || inputRate < 0 || outputRate < 0) return null;
  return (promptTokens * inputRate + completionTokens * outputRate) / 1_000_000;
}

export async function recordAiUsage(input: {
  requestId: string;
  userId: string;
  feature: AiFeature;
  examId?: string;
  questionId?: string;
  provider: string;
  model: string;
  status: "success" | "failed" | "guardrail" | "aborted";
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  estimatedUsage?: boolean;
  costUsd?: number | null;
  latencyMs?: number;
}) {
  try {
    await prisma.aiUsageEvent.create({
      data: {
        ...input,
        costUsd: input.costUsd ?? undefined,
        promptTokens: input.promptTokens ?? 0,
        completionTokens: input.completionTokens ?? 0,
        totalTokens: input.totalTokens ?? 0,
        estimatedUsage: input.estimatedUsage ?? false,
      },
    });
  } catch (error) {
    console.error("[ai-governance] usage event write failed", error instanceof Error ? error.message : error);
  }
}
