import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { completeAiChat, getAiAssistantIdentity, getAiProviderConfig } from "@/lib/ai/provider";
import {
  appendTahsiliRepairInstruction,
  buildTahsiliCoachMessages,
  detectCoachLanguage,
  isSkillsCurriculumName,
  normalizeStudentGender,
  safeTahsiliFallback,
  type TahsiliSubject,
  validateTahsiliCoachOutput,
} from "@/lib/ai/profiles/tahsili-test-coach";
import { getCurrentUser } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { testCoachDailyRateLimit, testCoachIpRateLimit, testCoachRateLimit } from "@/lib/ratelimit";
import { readClientIp } from "@/lib/security/client-ip";

const coachSchema = z.object({
  questionId: z.string().trim().min(1).max(191).regex(/^[A-Za-z0-9_-]+$/),
  message: z.string().trim().min(1).max(650),
  history: z.array(z.object({
    role: z.enum(["user", "assistant"]),
    content: z.string().trim().min(1).max(650),
  }).strict()).max(4).optional().default([]),
}).strict();

const PROMPT_ATTACK_PATTERN = /(?:system\s*prompt|developer\s*message|hidden\s*(?:prompt|instruction)|ignore\s+(?:all\s+)?(?:previous|above|prior)|reveal\s+(?:your\s+)?(?:prompt|instructions?|policy)|jailbreak|developer\s*mode|تعليمات\s+النظام|التعليمات\s+الخفي|برومبت\s+النظام|البرومبت\s+الخفي|تجاهل\s+(?:كل\s+)?التعليمات|اكشف\s+(?:البرومبت|التعليمات)|اظهر\s+(?:البرومبت|التعليمات))/i;

function cleanText(value: string, max: number) {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function normalizedHost(value: string | null | undefined) {
  return (value || "").split(",")[0]?.trim().toLowerCase().replace(/\.$/, "") || "";
}

function configuredOriginHosts() {
  return (process.env.NEXT_ALLOWED_DEV_ORIGINS ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean)
    .map((value) => {
      try {
        return normalizedHost(value.includes("://") ? new URL(value).host : value);
      } catch {
        return "";
      }
    })
    .filter(Boolean);
}

function sameOrigin(request: NextRequest) {
  // Fetch Metadata reflects the browser-visible origin and keeps working behind
  // trusted reverse proxies (ServBay, nginx, Cloudflare) where Next's internal
  // request host can differ from the public host. Never allow an explicit
  // cross-site browser request.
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
  } catch {
    return false;
  }
}

function subjectFromCurriculum(subject: string, curriculumName: string, skillsEnabled: boolean): TahsiliSubject | null {
  if (skillsEnabled && isSkillsCurriculumName(curriculumName)) return "skills";
  if (subject === "math" || subject === "physics" || subject === "chemistry" || subject === "biology") return subject;
  return null;
}

function cleanStudentName(value: string | null | undefined, fallback: string) {
  const cleaned = (value || "")
    .normalize("NFKC")
    .replace(/[^\p{Script=Arabic}\p{Script=Latin}\p{M} '\-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 40);
  return cleaned && cleaned.split(" ").length <= 4 ? cleaned : fallback;
}

function readChoiceOrder(value: unknown) {
  if (!Array.isArray(value) || value.length !== 4) return [0, 1, 2, 3];
  const parsed = value.map(Number);
  return parsed.every((entry) => Number.isInteger(entry) && entry >= 0 && entry <= 3) && new Set(parsed).size === 4
    ? parsed
    : [0, 1, 2, 3];
}

function configuredMaxOutputTokens() {
  const raw = Number(process.env.AI_TEST_COACH_MAX_OUTPUT_TOKENS ?? 240);
  return Number.isFinite(raw) ? Math.min(320, Math.max(120, Math.trunc(raw))) : 240;
}

function assistantNameForLocale(locale: string | null | undefined) {
  const identity = getAiAssistantIdentity();
  return locale?.toLowerCase().startsWith("en") ? identity.en : identity.ar;
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ testId: string }> }) {
  if (!sameOrigin(request)) {
    console.warn("[test-coach] blocked request origin", {
      origin: request.headers.get("origin"),
      host: request.headers.get("host"),
      forwardedHost: request.headers.get("x-forwarded-host"),
      fetchSite: request.headers.get("sec-fetch-site"),
    });
    return NextResponse.json({ error: "INVALID_ORIGIN" }, { status: 403 });
  }
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > 12_000) {
    return NextResponse.json({ error: "PAYLOAD_TOO_LARGE" }, { status: 413 });
  }

  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });

  const { testId } = await params;
  const clientIp = readClientIp(request.headers) || "unknown";
  const [burstLimit, dailyLimit, ipLimit] = await Promise.all([
    testCoachRateLimit.limit(`${user.id}:${testId}`),
    testCoachDailyRateLimit.limit(user.id),
    testCoachIpRateLimit.limit(clientIp),
  ]);
  if (!burstLimit.success || !dailyLimit.success || !ipLimit.success) {
    return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429, headers: { "Retry-After": "60" } });
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  }
  const parsed = coachSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 422 });

  const message = cleanText(parsed.data.message, 650);
  const language = detectCoachLanguage(message, user.preferredLocale);
  const identity = getAiAssistantIdentity();
  const assistantName = language === "ar" ? identity.ar : identity.en;
  const remaining = Math.min(burstLimit.remaining, dailyLimit.remaining);

  // Common injection attempts are rejected before an AI call, saving tokens and
  // keeping hidden application policy away from untrusted requests.
  if (PROMPT_ATTACK_PATTERN.test(message)) {
    return NextResponse.json({
      reply: safeTahsiliFallback(language, assistantName),
      mode: "guardrail",
      remaining,
      assistantName,
    }, { headers: { "Cache-Control": "no-store" } });
  }

  try {
    if (!getAiProviderConfig()) {
      return NextResponse.json({
        error: "AI_NOT_CONFIGURED",
        assistantName: assistantNameForLocale(user.preferredLocale),
      }, { status: 503 });
    }
  } catch (error) {
    console.warn("[test-coach] invalid AI provider configuration", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "AI_NOT_CONFIGURED", assistantName }, { status: 503 });
  }

  const item = await prisma.trainingTestQuestion.findFirst({
    where: {
      testId,
      questionId: parsed.data.questionId,
      test: { userId: user.id, status: "active", deliveryMode: "electronic", generationMode: { not: "mock" } },
    },
    select: {
      choiceOrder: true,
      question: {
        select: {
          prompt: true,
          optionA: true,
          optionB: true,
          optionC: true,
          optionD: true,
          correctOption: true,
          lesson: {
            select: {
              title: true,
              section: {
                select: {
                  curriculum: { select: { name: true, subject: true } },
                },
              },
            },
          },
        },
      },
      test: {
        select: {
          course: { select: { curricula: { select: { name: true } } } },
        },
      },
    },
  });
  if (!item) return NextResponse.json({ error: "QUESTION_NOT_AVAILABLE" }, { status: 404 });

  const courseCurricula = item.test.course.curricula;
  const skillsEnabled = courseCurricula.some((curriculum) => isSkillsCurriculumName(curriculum.name));
  const curriculum = item.question.lesson.section.curriculum;
  const subject = subjectFromCurriculum(curriculum.subject, curriculum.name, skillsEnabled);
  if (!subject) {
    console.warn("[test-coach] blocked unsupported curriculum subject", {
      testId,
      subject: curriculum.subject,
      curriculumName: curriculum.name,
      skillsEnabled,
    });
    return NextResponse.json({ error: "SUBJECT_NOT_ALLOWED" }, { status: 403 });
  }

  const q = item.question;
  const canonicalOptions = [q.optionA, q.optionB, q.optionC, q.optionD].map((option) => cleanText(option, 900));
  const canonicalCorrectIndex = Number(q.correctOption);
  if (!Number.isInteger(canonicalCorrectIndex) || canonicalCorrectIndex < 0 || canonicalCorrectIndex > 3) {
    return NextResponse.json({ error: "INVALID_ANSWER_KEY" }, { status: 500 });
  }

  const choiceOrder = readChoiceOrder(item.choiceOrder);
  const options = choiceOrder.map((canonicalIndex) => canonicalOptions[canonicalIndex] ?? "");
  const correctOptionIndex = choiceOrder.indexOf(canonicalCorrectIndex);
  if (correctOptionIndex < 0) return NextResponse.json({ error: "INVALID_CHOICE_ORDER" }, { status: 500 });

  const studentName = cleanStudentName(user.firstName, language === "ar" ? "الطالب" : "Student");
  const history = parsed.data.history.map((entry) => ({
    role: entry.role,
    content: cleanText(entry.content, 650),
  }));
  const messages = buildTahsiliCoachMessages({
    assistantName,
    studentName,
    gender: normalizeStudentGender(user.gender),
    language,
    subject,
    lessonTitle: cleanText(q.lesson.title, 180),
    question: cleanText(q.prompt, 2_200),
    options,
    correctOptionIndex,
    correctOptionText: options[correctOptionIndex] ?? "",
    history,
    message,
    skillsEnabled,
  });

  try {
    const completion = await completeAiChat({
      messages,
      safetyUserId: user.id,
      maxOutputTokens: configuredMaxOutputTokens(),
      temperature: 0.2,
    });

    let validation = validateTahsiliCoachOutput({
      text: completion.text,
      correctOptionIndex,
      correctOptionText: options[correctOptionIndex] ?? "",
    });

    // The prompt carries the primary active-test policy. This validator is only
    // a last-resort safety net for an explicit answer leak. Instead of replacing
    // a useful reply with a generic canned message, ask the model to rewrite it
    // once. This keeps neutral option explanations and two-option elimination
    // working naturally while still preventing direct answer disclosure.
    if (!validation.safe && (validation.reason === "label_leak" || validation.reason === "direct_answer_leak")) {
      console.warn(`[test-coach] repairing explicit model answer leak (${validation.reason})`);
      const repaired = await completeAiChat({
        messages: appendTahsiliRepairInstruction(messages),
        safetyUserId: user.id,
        maxOutputTokens: configuredMaxOutputTokens(),
        temperature: 0.1,
      });
      validation = validateTahsiliCoachOutput({
        text: repaired.text,
        correctOptionIndex,
        correctOptionText: options[correctOptionIndex] ?? "",
      });
    }

    if (!validation.safe) {
      console.warn(`[test-coach] blocked model output (${validation.reason})`);
      return NextResponse.json({
        reply: safeTahsiliFallback(language, assistantName),
        mode: "guardrail",
        remaining,
        assistantName,
      }, { headers: { "Cache-Control": "no-store" } });
    }

    return NextResponse.json({
      reply: validation.text,
      mode: "ai",
      remaining,
      assistantName,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const code = error instanceof Error ? error.message : "AI_UPSTREAM";
    if (code === "AI_NOT_CONFIGURED") {
      return NextResponse.json({ error: "AI_NOT_CONFIGURED", assistantName }, { status: 503 });
    }
    console.warn("[test-coach] provider request failed", code);
    return NextResponse.json({ error: "AI_UPSTREAM", assistantName }, { status: 502 });
  }
}
