"use server";

import { createHash, randomBytes } from "crypto";
import fs from "fs/promises";
import path from "path";
import { revalidatePath } from "next/cache";

import type {
  BookSubject,
  TelegramBotType,
  TelegramTeacherRole,
} from "@/app/generated/prisma/client";
import { getAdminActor } from "@/lib/admin";
import { encrypt } from "@/lib/crypto";
import { logEvent } from "@/lib/logger";
import prisma from "@/lib/prisma";
import {
  deleteTelegramWebhook,
  normalizeTelegramUsername,
  setTelegramWebhook,
  telegramApi,
  telegramTokenFromEncrypted,
} from "@/lib/telegram";

const BOT_TYPES = new Set<TelegramBotType>([
  "questions",
  "contact",
  "teacher",
  "supervisor",
]);
const SUBJECTS = new Set<BookSubject>([
  "math",
  "physics",
  "chemistry",
  "biology",
]);

export type TelegramActionResult = {
  ok: boolean;
  error?: string;
  warning?: string;
  activationCode?: string;
  botId?: string;
};

function botToken(value: unknown) {
  const token = String(value ?? "").trim();
  return /^\d{5,15}:[A-Za-z0-9_-]{20,100}$/.test(token) ? token : null;
}

function activationCode() {
  return randomBytes(6)
    .toString("base64url")
    .replace(/[-_]/g, "A")
    .toUpperCase()
    .slice(0, 8);
}

function hashCode(value: string) {
  return createHash("sha256").update(value.trim().toUpperCase()).digest("hex");
}

function defaultMessages(type: TelegramBotType) {
  if (type === "contact")
    return {
      startMessage: "أهلًا بك. اكتب رسالتك وسنحوّلها لفريق الإدارة.",
      autoReplyMessage: "تم استلام رسالتك بنجاح.",
      requireConfirmation: true,
    };
  if (type === "teacher")
    return {
      startMessage: "أدخل كود التفعيل المخصص لك للمتابعة.",
      autoReplyMessage: null,
      requireConfirmation: false,
    };
  if (type === "supervisor")
    return {
      startMessage: "هذا البوت مخصص لتنبيهات الإدارة.",
      autoReplyMessage: null,
      requireConfirmation: false,
    };
  return {
    startMessage:
      "هذا البوت مخصص لاستقبال أسئلة الطلاب داخل المجموعات المعتمدة.",
    autoReplyMessage: null,
    requireConfirmation: false,
  };
}

export async function createTelegramBot(
  formData: FormData,
): Promise<TelegramActionResult> {
  const guard = await getAdminActor({ permission: "SETTINGS_EDIT" });
  if (!guard) return { ok: false, error: "FORBIDDEN" };
  const name = String(formData.get("name") ?? "")
    .trim()
    .slice(0, 120);
  const type = String(formData.get("type") ?? "") as TelegramBotType;
  const token = botToken(formData.get("token"));
  const courseId = String(formData.get("courseId") ?? "").trim() || null;
  if (!name || !token || !BOT_TYPES.has(type))
    return { ok: false, error: "INVALID" };
  if (type === "questions") {
    if (!courseId) return { ok: false, error: "COURSE_REQUIRED" };
    const course = await prisma.availableCourses.findUnique({
      where: { id: courseId },
      select: { id: true },
    });
    if (!course) return { ok: false, error: "COURSE_REQUIRED" };
  }
  const me = await telegramApi<{
    id: number;
    is_bot: boolean;
    username?: string;
    first_name?: string;
  }>(token, "getMe");
  if (!me.ok || !me.result?.is_bot)
    return { ok: false, error: "INVALID_TOKEN" };
  const tokenEncrypted = encrypt(token);
  if (!tokenEncrypted) return { ok: false, error: "ENCRYPTION_FAILED" };
  const webhookSecret = randomBytes(32).toString("hex");
  const defaults = defaultMessages(type);
  const created = await prisma.telegramBot.create({
    data: {
      name,
      username: me.result.username ?? null,
      type,
      tokenEncrypted,
      webhookSecret,
      courseId: type === "questions" ? courseId : null,
      createdById: guard.user.id,
      ...defaults,
    },
    select: { id: true },
  });
  const webhook = await setTelegramWebhook(token, created.id, webhookSecret);
  if (!webhook.ok) {
    await prisma.telegramBot
      .update({ where: { id: created.id }, data: { isActive: false } })
      .catch(() => undefined);
  }
  await logEvent("ADMIN_CREATE_TELEGRAM_BOT", {
    actorId: guard.user.id,
    botId: created.id,
    type,
    webhookConnected: webhook.ok,
  });
  revalidatePath("/admin/settings");
  return {
    ok: true,
    botId: created.id,
    ...(webhook.ok ? {} : { warning: "WEBHOOK_FAILED" }),
  };
}

export async function retryTelegramWebhook(formData: FormData): Promise<void> {
  const guard = await getAdminActor({ permission: "SETTINGS_EDIT" });
  if (!guard) return;
  const botId = String(formData.get("botId") ?? "");
  if (!botId) return;
  const bot = await prisma.telegramBot.findUnique({
    where: { id: botId },
    select: { tokenEncrypted: true, webhookSecret: true },
  });
  if (!bot) return;
  const token = telegramTokenFromEncrypted(bot.tokenEncrypted);
  if (!token) return;
  const webhook = await setTelegramWebhook(token, botId, bot.webhookSecret);
  if (!webhook.ok) return;
  await prisma.telegramBot.update({
    where: { id: botId },
    data: { isActive: true },
  });
  await logEvent("ADMIN_RETRY_TELEGRAM_WEBHOOK", {
    actorId: guard.user.id,
    botId,
  });
  revalidatePath(`/admin/settings/telegram/${botId}`);
  revalidatePath("/admin/settings");
}

export async function updateTelegramBot(formData: FormData): Promise<void> {
  const guard = await getAdminActor({ permission: "SETTINGS_EDIT" });
  if (!guard) return;
  const botId = String(formData.get("botId") ?? "");
  const bot = await prisma.telegramBot.findUnique({
    where: { id: botId },
    select: { id: true, type: true, groups: { select: { id: true } } },
  });
  if (!bot) return;
  const name = String(formData.get("name") ?? "")
    .trim()
    .slice(0, 120);
  const contactTargetGroupId =
    String(formData.get("contactTargetGroupId") ?? "").trim() || null;
  if (
    contactTargetGroupId &&
    !bot.groups.some((group) => group.id === contactTargetGroupId)
  )
    return;
  await prisma.telegramBot.update({
    where: { id: botId },
    data: {
      ...(name ? { name } : {}),
      isActive: formData.get("isActive") === "true",
      startMessage:
        String(formData.get("startMessage") ?? "")
          .trim()
          .slice(0, 4000) || null,
      autoReplyMessage:
        String(formData.get("autoReplyMessage") ?? "")
          .trim()
          .slice(0, 4000) || null,
      requireConfirmation: formData.get("requireConfirmation") === "true",
      ...(bot.type === "contact" ? { contactTargetGroupId } : {}),
    },
  });
  await logEvent("ADMIN_UPDATE_TELEGRAM_BOT", {
    actorId: guard.user.id,
    botId,
  });
  revalidatePath(`/admin/settings/telegram/${botId}`);
  revalidatePath("/admin/settings");
}

export async function deleteTelegramBot(formData: FormData): Promise<void> {
  const guard = await getAdminActor({ permission: "SETTINGS_EDIT" });
  if (!guard) return;
  const botId = String(formData.get("botId") ?? "");
  const bot = await prisma.telegramBot.findUnique({
    where: { id: botId },
    select: { tokenEncrypted: true },
  });
  if (!bot) return;
  const token = telegramTokenFromEncrypted(bot.tokenEncrypted);
  if (token) await deleteTelegramWebhook(token);
  await prisma.telegramBot.delete({ where: { id: botId } });
  await logEvent("ADMIN_DELETE_TELEGRAM_BOT", {
    actorId: guard.user.id,
    botId,
  });
  revalidatePath("/admin/settings");
}

export async function createTelegramJoinGrant(
  formData: FormData,
): Promise<TelegramActionResult> {
  const guard = await getAdminActor({ permission: "SETTINGS_EDIT" });
  if (!guard) return { ok: false, error: "FORBIDDEN" };
  const botId = String(formData.get("botId") ?? "");
  const username = normalizeTelegramUsername(
    String(formData.get("telegramUsername") ?? ""),
  );
  if (!botId || !username) return { ok: false, error: "INVALID" };
  const exists = await prisma.telegramBot.findUnique({
    where: { id: botId },
    select: { id: true },
  });
  if (!exists) return { ok: false, error: "NOT_FOUND" };
  await prisma.telegramBotJoinGrant.updateMany({
    where: { botId, consumedAt: null },
    data: { expiresAt: new Date() },
  });
  await prisma.telegramBotJoinGrant.create({
    data: {
      botId,
      telegramUsername: username,
      expiresAt: new Date(Date.now() + 30 * 60_000),
    },
  });
  revalidatePath(`/admin/settings/telegram/${botId}`);
  return { ok: true };
}

export async function saveTelegramQuestionRoute(
  formData: FormData,
): Promise<void> {
  const guard = await getAdminActor({ permission: "SETTINGS_EDIT" });
  if (!guard) return;
  const botId = String(formData.get("botId") ?? "");
  const groupId = String(formData.get("groupId") ?? "");
  const curriculumId = String(formData.get("curriculumId") ?? "");
  const subject = String(formData.get("subject") ?? "") as BookSubject;
  if (!SUBJECTS.has(subject)) return;
  const bot = await prisma.telegramBot.findUnique({
    where: { id: botId },
    select: { type: true, courseId: true },
  });
  if (!bot || bot.type !== "questions" || !bot.courseId) return;
  const [group, curriculum] = await Promise.all([
    prisma.telegramBotGroup.findFirst({
      where: { id: groupId, botId, isActive: true },
      select: { id: true },
    }),
    prisma.curriculum.findFirst({
      where: { id: curriculumId, courseId: bot.courseId, subject },
      select: { id: true },
    }),
  ]);
  if (!group || !curriculum) return;
  await prisma.telegramQuestionRoute.upsert({
    where: {
      botId_groupId_curriculumId_subject: {
        botId,
        groupId,
        curriculumId,
        subject,
      },
    },
    create: { botId, groupId, curriculumId, subject },
    update: { isActive: true },
  });
  revalidatePath(`/admin/settings/telegram/${botId}`);
}

export async function deleteTelegramQuestionRoute(
  formData: FormData,
): Promise<void> {
  const guard = await getAdminActor({ permission: "SETTINGS_EDIT" });
  if (!guard) return;
  const botId = String(formData.get("botId") ?? "");
  const routeId = String(formData.get("routeId") ?? "");
  await prisma.telegramQuestionRoute.deleteMany({
    where: { id: routeId, botId },
  });
  revalidatePath(`/admin/settings/telegram/${botId}`);
}

export async function createTelegramTeacherIdentity(
  formData: FormData,
): Promise<TelegramActionResult> {
  const guard = await getAdminActor({ permission: "SETTINGS_EDIT" });
  if (!guard) return { ok: false, error: "FORBIDDEN" };
  const botId = String(formData.get("botId") ?? "");
  const displayName = String(formData.get("displayName") ?? "")
    .trim()
    .slice(0, 120);
  const role = String(formData.get("role") ?? "teacher") as TelegramTeacherRole;
  if (!displayName || !["teacher", "admin"].includes(role))
    return { ok: false, error: "INVALID" };
  const bot = await prisma.telegramBot.findUnique({
    where: { id: botId },
    select: { type: true },
  });
  if (!bot || bot.type !== "teacher") return { ok: false, error: "NOT_FOUND" };
  const rawScopes = [...new Set(formData.getAll("scope").map(String))].slice(
    0,
    100,
  );
  const scopeIds = rawScopes
    .map((entry) => entry.split(":")[0])
    .filter(Boolean);
  const curricula =
    role === "teacher"
      ? await prisma.curriculum.findMany({
          where: { id: { in: scopeIds } },
          select: { id: true, subject: true },
        })
      : [];
  if (role === "teacher" && curricula.length === 0)
    return { ok: false, error: "SCOPE_REQUIRED" };
  const code = activationCode();
  const identity = await prisma.telegramTeacherIdentity.create({
    data: {
      botId,
      displayName,
      role,
      activationCodeHash: hashCode(code),
      scopes:
        role === "teacher"
          ? {
              create: curricula.map((item) => ({
                curriculumId: item.id,
                subject: item.subject,
              })),
            }
          : undefined,
    },
    select: { id: true },
  });
  await logEvent("ADMIN_CREATE_TELEGRAM_TEACHER_IDENTITY", {
    actorId: guard.user.id,
    botId,
    identityId: identity.id,
    role,
  });
  revalidatePath(`/admin/settings/telegram/${botId}`);
  return { ok: true, activationCode: code };
}

export async function deleteTelegramTeacherIdentity(
  formData: FormData,
): Promise<void> {
  const guard = await getAdminActor({ permission: "SETTINGS_EDIT" });
  if (!guard) return;
  const botId = String(formData.get("botId") ?? "");
  const identityId = String(formData.get("identityId") ?? "");
  await prisma.telegramTeacherIdentity.deleteMany({
    where: { id: identityId, botId },
  });
  revalidatePath(`/admin/settings/telegram/${botId}`);
}

export async function saveTelegramUploadService(
  formData: FormData,
): Promise<TelegramActionResult> {
  const guard = await getAdminActor({ permission: "SETTINGS_EDIT" });
  if (!guard) return { ok: false, error: "FORBIDDEN" };
  const botId = String(formData.get("botId") ?? "");
  const name = String(formData.get("name") ?? "")
    .trim()
    .slice(0, 120);
  const rawUrl = String(formData.get("url") ?? "").trim();
  let url: string;
  try {
    const parsed = new URL(rawUrl);
    if (!/^https?:$/.test(parsed.protocol)) throw new Error();
    url = parsed.toString().slice(0, 1000);
  } catch {
    return { ok: false, error: "INVALID_URL" };
  }
  const bot = await prisma.telegramBot.findUnique({
    where: { id: botId },
    select: { type: true },
  });
  if (!bot || bot.type !== "teacher" || !name)
    return { ok: false, error: "INVALID" };
  const created = await prisma.telegramUploadService.create({
    data: { botId, name, url },
    select: { id: true },
  });
  const image = formData.get("tutorialImage");
  if (
    image instanceof File &&
    image.size > 0 &&
    image.size <= 5 * 1024 * 1024 &&
    ["image/jpeg", "image/png", "image/webp"].includes(image.type)
  ) {
    const extension =
      image.type === "image/png"
        ? ".png"
        : image.type === "image/webp"
          ? ".webp"
          : ".jpg";
    const dir = path.join(process.cwd(), "storage", "telegram-tutorials");
    await fs.mkdir(dir, { recursive: true });
    await fs
      .writeFile(
        path.join(dir, `${created.id}${extension}`),
        Buffer.from(await image.arrayBuffer()),
        { flag: "wx" },
      )
      .catch(() => undefined);
    await prisma.telegramUploadService.update({
      where: { id: created.id },
      data: {
        tutorialImagePath: `/api/files/telegram-tutorials/${created.id}`,
      },
    });
  }
  revalidatePath(`/admin/settings/telegram/${botId}`);
  return { ok: true };
}

export async function saveTelegramUploadServiceForm(
  formData: FormData,
): Promise<void> {
  await saveTelegramUploadService(formData);
}

export async function deleteTelegramUploadService(
  formData: FormData,
): Promise<void> {
  const guard = await getAdminActor({ permission: "SETTINGS_EDIT" });
  if (!guard) return;
  const botId = String(formData.get("botId") ?? "");
  const serviceId = String(formData.get("serviceId") ?? "");
  const service = await prisma.telegramUploadService.findFirst({
    where: { id: serviceId, botId },
    select: { id: true },
  });
  if (!service) return;
  await prisma.telegramUploadService.delete({ where: { id: serviceId } });
  const dir = path.join(process.cwd(), "storage", "telegram-tutorials");
  await Promise.allSettled(
    [".png", ".jpg", ".webp"].map((ext) =>
      fs.unlink(path.join(dir, `${serviceId}${ext}`)),
    ),
  );
  revalidatePath(`/admin/settings/telegram/${botId}`);
}
