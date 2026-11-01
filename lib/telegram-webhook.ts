import { createHash } from "crypto";

import prisma from "@/lib/prisma";
import { getSiteUrl } from "@/lib/seo";
import {
  isTelegramGroupAdmin,
  sanitizeTelegramText,
  telegramApi,
  telegramTokenFromEncrypted,
} from "@/lib/telegram";

type TgUser = {
  id: number;
  is_bot?: boolean;
  first_name?: string;
  last_name?: string;
  username?: string;
};
type TgChat = { id: number; type?: string; title?: string; username?: string };
type TgMessage = {
  message_id: number;
  chat: TgChat;
  from?: TgUser;
  text?: string;
  caption?: string;
  reply_to_message?: TgMessage;
  new_chat_members?: TgUser[];
};
type TgCallback = {
  id: string;
  from: TgUser;
  data?: string;
  message?: TgMessage;
};
type TgMemberUpdate = {
  chat: TgChat;
  from: TgUser;
  new_chat_member?: { status?: string };
};
export type TelegramUpdate = {
  update_id?: number;
  message?: TgMessage;
  callback_query?: TgCallback;
  my_chat_member?: TgMemberUpdate;
};

type RuntimeBot = {
  id: string;
  name: string;
  username: string | null;
  type: "questions" | "contact" | "teacher" | "supervisor";
  tokenEncrypted: string;
  isActive: boolean;
  startMessage: string | null;
  autoReplyMessage: string | null;
  requireConfirmation: boolean;
  contactTargetGroupId: string | null;
  createdById: string;
};

const chatId = (value: number | string) => String(value);
const userId = (value: number | string) => String(value);
const isGroup = (chat: TgChat) =>
  chat.type === "group" || chat.type === "supergroup";
const callbackMessage = (callback: TgCallback) => callback.message;

export async function handleTelegramUpdate(
  bot: RuntimeBot,
  update: TelegramUpdate,
) {
  const token = telegramTokenFromEncrypted(bot.tokenEncrypted);
  if (!token || !bot.isActive) return;
  if (update.my_chat_member) {
    await handleMembership(bot, token, update.my_chat_member);
    return;
  }
  if (update.callback_query) {
    if (bot.type === "questions")
      await handleQuestionCallback(bot, token, update.callback_query);
    else if (bot.type === "contact")
      await handleContactCallback(bot, token, update.callback_query);
    else await handleTeacherCallback(bot, token, update.callback_query);
    return;
  }
  if (!update.message) return;
  if (bot.type === "questions")
    await handleQuestionMessage(bot, token, update.message);
  else if (bot.type === "contact")
    await handleContactMessage(bot, token, update.message);
  else await handleTeacherMessage(bot, token, update.message);
}

async function handleMembership(
  bot: RuntimeBot,
  token: string,
  update: TgMemberUpdate,
) {
  if (!isGroup(update.chat)) return;
  const status = update.new_chat_member?.status ?? "";
  const id = chatId(update.chat.id);
  if (["left", "kicked"].includes(status)) {
    await prisma.telegramBotGroup.updateMany({
      where: { botId: bot.id, chatId: id },
      data: { isActive: false, lastSeenAt: new Date() },
    });
    return;
  }
  if (!["member", "administrator"].includes(status)) return;
  const username = update.from.username?.trim().toLowerCase() ?? "";
  const grant = username
    ? await prisma.telegramBotJoinGrant.findFirst({
        where: {
          botId: bot.id,
          telegramUsername: username,
          consumedAt: null,
          expiresAt: { gt: new Date() },
        },
        orderBy: { createdAt: "desc" },
        select: { id: true },
      })
    : null;
  if (!grant) {
    await telegramApi(token, "leaveChat", { chat_id: id });
    return;
  }
  await prisma.$transaction([
    prisma.telegramBotJoinGrant.update({
      where: { id: grant.id },
      data: { consumedAt: new Date(), consumedChatId: id },
    }),
    prisma.telegramBotGroup.upsert({
      where: { botId_chatId: { botId: bot.id, chatId: id } },
      create: {
        botId: bot.id,
        chatId: id,
        title: sanitizeTelegramText(update.chat.title ?? "مجموعة", 180),
        username: update.chat.username ?? null,
        addedByTelegramUserId: userId(update.from.id),
      },
      update: {
        title: sanitizeTelegramText(update.chat.title ?? "مجموعة", 180),
        username: update.chat.username ?? null,
        addedByTelegramUserId: userId(update.from.id),
        isActive: true,
        lastSeenAt: new Date(),
      },
    }),
  ]);
  await telegramApi(token, "sendMessage", {
    chat_id: id,
    text: "تم ربط المجموعة بنجاح. أكمل إعداد التوجيه من لوحة الإدارة.",
  });
}

async function handleQuestionMessage(
  bot: RuntimeBot,
  token: string,
  message: TgMessage,
) {
  if (!isGroup(message.chat)) {
    if (message.chat.type === "private")
      await telegramApi(token, "sendMessage", {
        chat_id: chatId(message.chat.id),
        text: bot.startMessage ?? "هذا البوت مخصص للمجموعات المعتمدة.",
      });
    return;
  }
  const replyId = message.reply_to_message?.message_id;
  if (!replyId || !message.from) return;
  const group = await prisma.telegramBotGroup.findFirst({
    where: { botId: bot.id, chatId: chatId(message.chat.id), isActive: true },
    select: { id: true },
  });
  if (!group) return;
  const dispatch = await prisma.telegramQuestionDispatch.findFirst({
    where: {
      botId: bot.id,
      groupId: group.id,
      telegramMessageId: String(replyId),
    },
    select: { questionId: true },
  });
  if (!dispatch) return;
  const admin = await isTelegramGroupAdmin(
    token,
    chatId(message.chat.id),
    userId(message.from.id),
  );
  if (!admin) return;
  const answer = sanitizeTelegramText(message.text ?? message.caption, 3000);
  if (!answer) return;
  await prisma.lessonQuestionAnswer.upsert({
    where: { questionId: dispatch.questionId },
    create: {
      questionId: dispatch.questionId,
      authorId: bot.createdById,
      content: answer,
    },
    update: { authorId: bot.createdById, content: answer },
  });
  await telegramApi(token, "sendMessage", {
    chat_id: chatId(message.chat.id),
    reply_to_message_id: message.message_id,
    text: "تم حفظ الرد في المنصة.",
  });
}

async function handleQuestionCallback(
  bot: RuntimeBot,
  token: string,
  callback: TgCallback,
) {
  const data = callback.data ?? "";
  const message = callbackMessage(callback);
  if (!message || !isGroup(message.chat)) return;
  const admin = await isTelegramGroupAdmin(
    token,
    chatId(message.chat.id),
    userId(callback.from.id),
  );
  if (!admin) {
    await answerCallback(
      token,
      callback.id,
      "هذا الإجراء لمشرفي المجموعة فقط.",
    );
    return;
  }
  const [action, dispatchId] = data.split(":", 2);
  if (!dispatchId) return;
  const dispatch = await prisma.telegramQuestionDispatch.findUnique({
    where: { id: dispatchId },
    select: { id: true, questionId: true },
  });
  if (!dispatch) return;
  if (action === "qh" || action === "qd") {
    const destructive = action === "qd";
    await telegramApi(token, "editMessageReplyMarkup", {
      chat_id: chatId(message.chat.id),
      message_id: message.message_id,
      reply_markup: {
        inline_keyboard: [
          [
            {
              text: destructive ? "تأكيد الحذف" : "تأكيد الإخفاء",
              callback_data: `${action}c:${dispatchId}`,
            },
            { text: "إلغاء", callback_data: `qcancel:${dispatchId}` },
          ],
        ],
      },
    });
    await answerCallback(token, callback.id, "أكد الإجراء.");
    return;
  }
  if (action === "qcancel") {
    await restoreQuestionButtons(token, message, dispatchId);
    await answerCallback(token, callback.id, "تم الإلغاء.");
    return;
  }
  if (action === "qhc") {
    await prisma.lessonQuestion.updateMany({
      where: { id: dispatch.questionId },
      data: { isVisible: false },
    });
    await telegramApi(token, "editMessageReplyMarkup", {
      chat_id: chatId(message.chat.id),
      message_id: message.message_id,
      reply_markup: { inline_keyboard: [] },
    });
    await answerCallback(token, callback.id, "تم إخفاء السؤال.");
    return;
  }
  if (action === "qdc") {
    await prisma.lessonQuestion.deleteMany({
      where: { id: dispatch.questionId },
    });
    await telegramApi(token, "deleteMessage", {
      chat_id: chatId(message.chat.id),
      message_id: message.message_id,
    });
    await answerCallback(token, callback.id, "تم حذف السؤال.");
  }
}

async function restoreQuestionButtons(
  token: string,
  message: TgMessage,
  dispatchId: string,
) {
  await telegramApi(token, "editMessageReplyMarkup", {
    chat_id: chatId(message.chat.id),
    message_id: message.message_id,
    reply_markup: {
      inline_keyboard: [
        [
          { text: "إخفاء السؤال", callback_data: `qh:${dispatchId}` },
          { text: "حذف السؤال", callback_data: `qd:${dispatchId}` },
        ],
      ],
    },
  });
}
async function answerCallback(token: string, id: string, text: string) {
  await telegramApi(token, "answerCallbackQuery", {
    callback_query_id: id,
    text,
    show_alert: false,
  });
}

async function contactTarget(bot: RuntimeBot) {
  if (!bot.contactTargetGroupId) return null;
  return prisma.telegramBotGroup.findFirst({
    where: { id: bot.contactTargetGroupId, botId: bot.id, isActive: true },
    select: { id: true, chatId: true, title: true },
  });
}

async function handleContactMessage(
  bot: RuntimeBot,
  token: string,
  message: TgMessage,
) {
  if (isGroup(message.chat)) {
    if (!message.reply_to_message) return;
    const mapping = await prisma.telegramContactMessage.findFirst({
      where: {
        targetChatId: chatId(message.chat.id),
        targetMessageId: String(message.reply_to_message.message_id),
      },
      select: {
        threadId: true,
        thread: { select: { telegramChatId: true, isBlocked: true } },
        id: true,
      },
    });
    if (!mapping || mapping.thread.isBlocked) return;
    const copied = await telegramApi<{ message_id: number }>(
      token,
      "copyMessage",
      {
        chat_id: mapping.thread.telegramChatId,
        from_chat_id: chatId(message.chat.id),
        message_id: message.message_id,
      },
    );
    if (copied.ok && copied.result?.message_id)
      await prisma.telegramContactMessage.create({
        data: {
          threadId: mapping.threadId,
          direction: "outbound",
          sourceChatId: chatId(message.chat.id),
          sourceMessageId: String(message.message_id),
          targetChatId: mapping.thread.telegramChatId,
          targetMessageId: String(copied.result.message_id),
        },
      });
    return;
  }
  if (message.chat.type !== "private" || !message.from) return;
  if (message.text?.trim() === "/start") {
    await telegramApi(token, "sendMessage", {
      chat_id: chatId(message.chat.id),
      text: bot.startMessage ?? "أهلًا بك. اكتب رسالتك.",
    });
    return;
  }
  const thread = await prisma.telegramContactThread.upsert({
    where: {
      botId_telegramUserId: {
        botId: bot.id,
        telegramUserId: userId(message.from.id),
      },
    },
    create: {
      botId: bot.id,
      telegramUserId: userId(message.from.id),
      telegramChatId: chatId(message.chat.id),
      telegramUsername: message.from.username ?? null,
      firstName: sanitizeTelegramText(message.from.first_name, 100) || null,
      lastName: sanitizeTelegramText(message.from.last_name, 100) || null,
    },
    update: {
      telegramChatId: chatId(message.chat.id),
      telegramUsername: message.from.username ?? null,
      firstName: sanitizeTelegramText(message.from.first_name, 100) || null,
      lastName: sanitizeTelegramText(message.from.last_name, 100) || null,
      lastMessageAt: new Date(),
    },
  });
  if (thread.isBlocked) {
    await telegramApi(token, "sendMessage", {
      chat_id: chatId(message.chat.id),
      text: "تعذر إرسال الرسالة.",
    });
    return;
  }
  const target = await contactTarget(bot);
  if (!target) {
    await telegramApi(token, "sendMessage", {
      chat_id: chatId(message.chat.id),
      text: "قناة الاستقبال غير مهيأة حاليًا.",
    });
    return;
  }
  if (bot.requireConfirmation) {
    const pending = await prisma.telegramContactPending.upsert({
      where: {
        botId_telegramUserId: {
          botId: bot.id,
          telegramUserId: userId(message.from.id),
        },
      },
      create: {
        botId: bot.id,
        telegramUserId: userId(message.from.id),
        telegramChatId: chatId(message.chat.id),
        telegramMessageId: String(message.message_id),
        expiresAt: new Date(Date.now() + 10 * 60_000),
      },
      update: {
        telegramChatId: chatId(message.chat.id),
        telegramMessageId: String(message.message_id),
        expiresAt: new Date(Date.now() + 10 * 60_000),
      },
    });
    await telegramApi(token, "sendMessage", {
      chat_id: chatId(message.chat.id),
      text: "هل تريد إرسال هذه الرسالة؟",
      reply_markup: {
        inline_keyboard: [
          [
            { text: "إرسال", callback_data: `cs:${pending.id}` },
            { text: "إلغاء", callback_data: `cc:${pending.id}` },
          ],
        ],
      },
    });
    return;
  }
  await forwardContact(bot, token, thread.id, message, target.chatId);
}

async function forwardContact(
  bot: RuntimeBot,
  token: string,
  threadId: string,
  message: TgMessage,
  targetChatId: string,
) {
  const thread = await prisma.telegramContactThread.findUnique({
    where: { id: threadId },
  });
  if (!thread) return;
  const header = [
    "📩 رسالة جديدة",
    `الاسم: ${[thread.firstName, thread.lastName].filter(Boolean).join(" ") || "—"}`,
    `المستخدم: ${thread.telegramUsername ? `@${thread.telegramUsername}` : "—"}`,
    `Telegram ID: ${thread.telegramUserId}`,
  ].join("\n");
  const head = await telegramApi<{ message_id: number }>(token, "sendMessage", {
    chat_id: targetChatId,
    text: header,
    reply_markup: {
      inline_keyboard: [
        [{ text: "حظر المرسل", callback_data: `cb:${thread.id}` }],
      ],
    },
  });
  const copied = await telegramApi<{ message_id: number }>(
    token,
    "copyMessage",
    {
      chat_id: targetChatId,
      from_chat_id: chatId(message.chat.id),
      message_id: message.message_id,
      ...(head.ok && head.result?.message_id
        ? { reply_to_message_id: head.result.message_id }
        : {}),
    },
  );
  if (copied.ok && copied.result?.message_id)
    await prisma.telegramContactMessage.create({
      data: {
        threadId,
        direction: "inbound",
        sourceChatId: chatId(message.chat.id),
        sourceMessageId: String(message.message_id),
        targetChatId,
        targetMessageId: String(copied.result.message_id),
      },
    });
  if (bot.autoReplyMessage)
    await telegramApi(token, "sendMessage", {
      chat_id: chatId(message.chat.id),
      text: bot.autoReplyMessage,
    });
}

async function handleContactCallback(
  bot: RuntimeBot,
  token: string,
  callback: TgCallback,
) {
  const data = callback.data ?? "";
  const message = callback.message;
  if (!message) return;
  const [action, id] = data.split(":", 2);
  if (!id) return;
  if (action === "cs" || action === "cc") {
    const pending = await prisma.telegramContactPending.findUnique({
      where: { id },
    });
    if (
      !pending ||
      pending.expiresAt <= new Date() ||
      pending.telegramUserId !== userId(callback.from.id)
    ) {
      await answerCallback(token, callback.id, "انتهت صلاحية الطلب.");
      return;
    }
    if (action === "cc") {
      await prisma.telegramContactPending.delete({ where: { id } });
      await answerCallback(token, callback.id, "تم الإلغاء.");
      return;
    }
    const target = await contactTarget(bot);
    const thread = await prisma.telegramContactThread.findUnique({
      where: {
        botId_telegramUserId: {
          botId: bot.id,
          telegramUserId: pending.telegramUserId,
        },
      },
    });
    if (target && thread) {
      const fakeMessage: TgMessage = {
        message_id: Number(pending.telegramMessageId),
        chat: { id: Number(pending.telegramChatId), type: "private" },
      };
      await forwardContact(bot, token, thread.id, fakeMessage, target.chatId);
    }
    await prisma.telegramContactPending.delete({ where: { id } });
    await answerCallback(token, callback.id, "تم الإرسال.");
    return;
  }
  if (!isGroup(message.chat)) return;
  const admin = await isTelegramGroupAdmin(
    token,
    chatId(message.chat.id),
    userId(callback.from.id),
  );
  if (!admin) {
    await answerCallback(token, callback.id, "لمشرفي المجموعة فقط.");
    return;
  }
  if (action === "cb") {
    await telegramApi(token, "editMessageReplyMarkup", {
      chat_id: chatId(message.chat.id),
      message_id: message.message_id,
      reply_markup: {
        inline_keyboard: [
          [
            { text: "تأكيد الحظر", callback_data: `cbc:${id}` },
            { text: "إلغاء", callback_data: `cban_cancel:${id}` },
          ],
        ],
      },
    });
    await answerCallback(token, callback.id, "أكد الحظر.");
    return;
  }
  if (action === "cban_cancel") {
    await telegramApi(token, "editMessageReplyMarkup", {
      chat_id: chatId(message.chat.id),
      message_id: message.message_id,
      reply_markup: {
        inline_keyboard: [[{ text: "حظر المرسل", callback_data: `cb:${id}` }]],
      },
    });
    return;
  }
  if (action === "cbc") {
    await prisma.telegramContactThread.updateMany({
      where: { id, botId: bot.id },
      data: { isBlocked: true },
    });
    await telegramApi(token, "editMessageReplyMarkup", {
      chat_id: chatId(message.chat.id),
      message_id: message.message_id,
      reply_markup: { inline_keyboard: [] },
    });
    await answerCallback(token, callback.id, "تم حظر المرسل من هذا البوت.");
  }
}

function hashActivation(value: string) {
  return createHash("sha256").update(value.trim().toUpperCase()).digest("hex");
}
async function teacherIdentity(botId: string, telegramUserId: string) {
  return prisma.telegramTeacherIdentity.findFirst({
    where: { botId, telegramUserId, isActive: true },
    select: {
      id: true,
      role: true,
      displayName: true,
      scopes: {
        select: {
          id: true,
          curriculumId: true,
          subject: true,
          curriculum: {
            select: {
              name: true,
              sections: {
                orderBy: { sortOrder: "asc" },
                select: {
                  id: true,
                  title: true,
                  lessons: {
                    orderBy: { sortOrder: "asc" },
                    select: { id: true, title: true },
                  },
                },
              },
            },
          },
        },
      },
    },
  });
}
async function setState(
  botId: string,
  telegramUserId: string,
  state: string,
  data: Record<string, string> = {},
) {
  await prisma.telegramConversationState.upsert({
    where: { botId_telegramUserId: { botId, telegramUserId } },
    create: {
      botId,
      telegramUserId,
      state,
      data,
      expiresAt: new Date(Date.now() + 30 * 60_000),
    },
    update: { state, data, expiresAt: new Date(Date.now() + 30 * 60_000) },
  });
}
async function clearState(botId: string, telegramUserId: string) {
  await prisma.telegramConversationState.deleteMany({
    where: { botId, telegramUserId },
  });
}
const teacherKeyboard = {
  keyboard: [
    [{ text: "رفع شرح" }, { text: "متابعة التقدم" }],
    [{ text: "شرائح المنهج (قريبًا)" }],
  ],
  resize_keyboard: true,
};

async function handleTeacherMessage(
  bot: RuntimeBot,
  token: string,
  message: TgMessage,
) {
  if (message.chat.type !== "private" || !message.from) return;
  const uid = userId(message.from.id);
  let identity = await teacherIdentity(bot.id, uid);
  const text = sanitizeTelegramText(message.text, 1000);
  if (!identity) {
    if (text === "/start") {
      await telegramApi(token, "sendMessage", {
        chat_id: chatId(message.chat.id),
        text: bot.startMessage ?? "أدخل كود التفعيل.",
      });
      return;
    }
    if (!text) return;
    const candidate = await prisma.telegramTeacherIdentity.findFirst({
      where: {
        botId: bot.id,
        activationCodeHash: hashActivation(text),
        isActive: true,
      },
      select: { id: true, telegramUserId: true },
    });
    if (!candidate || candidate.telegramUserId) {
      await telegramApi(token, "sendMessage", {
        chat_id: chatId(message.chat.id),
        text: "كود التفعيل غير صحيح أو مستخدم مسبقًا.",
      });
      return;
    }
    await prisma.telegramTeacherIdentity.update({
      where: { id: candidate.id },
      data: {
        telegramUserId: uid,
        telegramUsername: message.from.username ?? null,
        activatedAt: new Date(),
      },
    });
    identity = await teacherIdentity(bot.id, uid);
    await telegramApi(token, "sendMessage", {
      chat_id: chatId(message.chat.id),
      text: "تم التفعيل بنجاح.",
      reply_markup: teacherKeyboard,
    });
    return;
  }
  if (text === "/start") {
    await telegramApi(token, "sendMessage", {
      chat_id: chatId(message.chat.id),
      text: `أهلًا ${identity.displayName}`,
      reply_markup: teacherKeyboard,
    });
    return;
  }
  const state = await prisma.telegramConversationState.findUnique({
    where: { botId_telegramUserId: { botId: bot.id, telegramUserId: uid } },
  });
  if (state && state.expiresAt <= new Date()) await clearState(bot.id, uid);
  if (state?.state === "teacher_wait_url") {
    let url: string;
    try {
      const u = new URL(text);
      if (!/^https?:$/.test(u.protocol)) throw new Error();
      url = u.toString().slice(0, 1000);
    } catch {
      await telegramApi(token, "sendMessage", {
        chat_id: chatId(message.chat.id),
        text: "أرسل رابطًا صحيحًا يبدأ بـ http أو https.",
      });
      return;
    }
    const lessonId =
      typeof state.data === "object" && state.data && "lessonId" in state.data
        ? String((state.data as Record<string, unknown>).lessonId)
        : "";
    const lesson = await prisma.lesson.findFirst({
      where: {
        id: lessonId,
        section: {
          curriculum: {
            telegramTeacherScopes: { some: { identityId: identity.id } },
          },
        },
      },
      select: {
        id: true,
        title: true,
        section: {
          select: {
            title: true,
            curriculum: { select: { name: true, subject: true } },
          },
        },
      },
    });
    if (!lesson) return;
    await prisma.telegramTeacherSubmission.create({
      data: { botId: bot.id, identityId: identity.id, lessonId, url },
      select: { id: true },
    });
    await clearState(bot.id, uid);
    await telegramApi(token, "sendMessage", {
      chat_id: chatId(message.chat.id),
      text: "تم استلام الشرح وهو الآن قيد المراجعة.",
      reply_markup: teacherKeyboard,
    });
    return;
  }
  if (state?.state === "teacher_reject_reason" && identity.role === "admin") {
    const submissionId =
      typeof state.data === "object" &&
      state.data &&
      "submissionId" in state.data
        ? String((state.data as Record<string, unknown>).submissionId)
        : "";
    const reason = sanitizeTelegramText(text, 500);
    if (!reason) return;
    const submission = await prisma.telegramTeacherSubmission.findFirst({
      where: { id: submissionId, botId: bot.id, status: "pending" },
      select: {
        id: true,
        identity: { select: { telegramUserId: true } },
        lesson: { select: { title: true } },
      },
    });
    if (submission) {
      await prisma.telegramTeacherSubmission.update({
        where: { id: submission.id },
        data: { status: "rejected", rejectionReason: reason },
      });
      if (submission.identity.telegramUserId)
        await telegramApi(token, "sendMessage", {
          chat_id: submission.identity.telegramUserId,
          text: `تم رفض شرح درس «${submission.lesson.title}».\nالسبب: ${reason}`,
        });
    }
    await clearState(bot.id, uid);
    await telegramApi(token, "sendMessage", {
      chat_id: chatId(message.chat.id),
      text: "تم تسجيل الرفض وإبلاغ المعلم.",
    });
    return;
  }
  if (text === "رفع شرح" && identity.role === "teacher") {
    await sendTeacherScopes(bot, token, message.chat.id, identity, "upload");
    return;
  }
  if (text === "متابعة التقدم" && identity.role === "teacher") {
    await sendTeacherScopes(bot, token, message.chat.id, identity, "progress");
    return;
  }
  if (text.startsWith("شرائح المنهج")) {
    await telegramApi(token, "sendMessage", {
      chat_id: chatId(message.chat.id),
      text: "هذه الميزة ستتوفر قريبًا.",
    });
  }
}

async function sendTeacherScopes(
  bot: RuntimeBot,
  token: string,
  chat: number,
  identity: NonNullable<Awaited<ReturnType<typeof teacherIdentity>>>,
  mode: "upload" | "progress",
) {
  if (!identity.scopes.length) {
    await telegramApi(token, "sendMessage", {
      chat_id: chatId(chat),
      text: "لا توجد مناهج مرتبطة بصلاحيتك.",
    });
    return;
  }
  await telegramApi(token, "sendMessage", {
    chat_id: chatId(chat),
    text:
      mode === "upload"
        ? "اختر المنهج والمادة لرفع الشرح:"
        : "اختر المنهج والمادة لعرض التقدم:",
    reply_markup: {
      inline_keyboard: identity.scopes
        .slice(0, 80)
        .map((scope) => [
          {
            text: `${scope.curriculum.name} — ${subjectArabic(scope.subject)}`,
            callback_data: `t${mode === "upload" ? "u" : "p"}:${scope.id}`,
          },
        ]),
    },
  });
}
function subjectArabic(subject: string) {
  return subject === "math"
    ? "الرياضيات"
    : subject === "physics"
      ? "الفيزياء"
      : subject === "chemistry"
        ? "الكيمياء"
        : "الأحياء";
}

async function handleTeacherCallback(
  bot: RuntimeBot,
  token: string,
  callback: TgCallback,
) {
  const message = callback.message;
  if (!message || message.chat.type !== "private") return;
  const uid = userId(callback.from.id);
  const identity = await teacherIdentity(bot.id, uid);
  if (!identity) return;
  const [action, id] = String(callback.data ?? "").split(":", 2);
  if (!id) return;
  if (action === "tu" || action === "tp") {
    const scope = identity.scopes.find((s) => s.id === id);
    if (!scope) return;
    if (action === "tp") {
      await sendProgress(bot, token, message.chat.id, identity.id, scope);
      await answerCallback(token, callback.id, "تم إرسال التقدم.");
      return;
    }
    const lessons = scope.curriculum.sections.flatMap((section) =>
      section.lessons.map((lesson) => ({
        id: lesson.id,
        label: `${section.title} — ${lesson.title}`,
      })),
    );
    await telegramApi(token, "sendMessage", {
      chat_id: chatId(message.chat.id),
      text: "اختر الدرس:",
      reply_markup: {
        inline_keyboard: lessons
          .slice(0, 90)
          .map((lesson) => [
            {
              text: lesson.label.slice(0, 55),
              callback_data: `tl:${lesson.id}`,
            },
          ]),
      },
    });
    return;
  }
  if (action === "tl") {
    const allowed = identity.scopes.some((scope) =>
      scope.curriculum.sections.some((section) =>
        section.lessons.some((lesson) => lesson.id === id),
      ),
    );
    if (!allowed) return;
    await setState(bot.id, uid, "teacher_wait_url", { lessonId: id });
    const services = await prisma.telegramUploadService.findMany({
      where: { botId: bot.id, isActive: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      take: 20,
    });
    await telegramApi(token, "sendMessage", {
      chat_id: chatId(message.chat.id),
      text: "ارفع الفيديو في إحدى الخدمات التالية ثم أرسل الرابط هنا.",
    });
    for (const service of services) {
      if (service.tutorialImagePath)
        await telegramApi(token, "sendPhoto", {
          chat_id: chatId(message.chat.id),
          photo: new URL(service.tutorialImagePath, getSiteUrl()).toString(),
          caption: `${service.name}\n${service.url}`,
        });
      else
        await telegramApi(token, "sendMessage", {
          chat_id: chatId(message.chat.id),
          text: `${service.name}\n${service.url}`,
        });
    }
    return;
  }
  if (action === "tr" && identity.role === "admin") {
    const submission = await prisma.telegramTeacherSubmission.findFirst({
      where: { id, botId: bot.id, status: "pending" },
      select: { id: true },
    });
    if (!submission) return;
    await telegramApi(token, "editMessageReplyMarkup", {
      chat_id: chatId(message.chat.id),
      message_id: message.message_id,
      reply_markup: {
        inline_keyboard: [
          [
            { text: "تأكيد الرفض", callback_data: `trc:${id}` },
            { text: "إلغاء", callback_data: `trcancel:${id}` },
          ],
        ],
      },
    });
    return;
  }
  if (action === "trcancel" && identity.role === "admin") {
    await telegramApi(token, "editMessageReplyMarkup", {
      chat_id: chatId(message.chat.id),
      message_id: message.message_id,
      reply_markup: {
        inline_keyboard: [[{ text: "رفض", callback_data: `tr:${id}` }]],
      },
    });
    return;
  }
  if (action === "trc" && identity.role === "admin") {
    await setState(bot.id, uid, "teacher_reject_reason", { submissionId: id });
    await telegramApi(token, "sendMessage", {
      chat_id: chatId(message.chat.id),
      text: "اكتب سبب الرفض ليصل للمعلم.",
    });
    return;
  }
}

async function sendProgress(
  bot: RuntimeBot,
  token: string,
  chat: number,
  identityId: string,
  scope: NonNullable<
    Awaited<ReturnType<typeof teacherIdentity>>
  >["scopes"][number],
) {
  const submissions = await prisma.telegramTeacherSubmission.findMany({
    where: {
      botId: bot.id,
      identityId,
      lesson: { section: { curriculumId: scope.curriculumId } },
    },
    orderBy: { createdAt: "desc" },
    select: { lessonId: true, status: true },
    take: 1000,
  });
  const latest = new Map<string, string>();
  for (const s of submissions)
    if (!latest.has(s.lessonId)) latest.set(s.lessonId, s.status);
  for (const section of scope.curriculum.sections) {
    const lines = section.lessons.map((lesson) => {
      const st = latest.get(lesson.id);
      const label =
        st === "approved"
          ? "معتمد"
          : st === "rejected"
            ? "مرفوض — يحتاج تعديل"
            : st === "pending"
              ? "قيد المراجعة"
              : "لم يتم الرفع";
      return `• ${lesson.title}: ${label}`;
    });
    await telegramApi(token, "sendMessage", {
      chat_id: chatId(chat),
      text: `${section.title}\n${lines.join("\n")}`,
    });
  }
}
