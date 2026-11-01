import prisma from "@/lib/prisma";
import { sanitizeTelegramText, telegramApi, telegramTokenFromEncrypted } from "@/lib/telegram";

export async function dispatchLessonQuestionToTelegram(questionId: string) {
  const question = await prisma.lessonQuestion.findUnique({
    where: { id: questionId },
    select: {
      id: true, content: true,
      user: { select: { firstName: true, lastName: true } },
      lesson: { select: { title: true, section: { select: { title: true, curriculum: { select: { id: true, name: true, subject: true, courseId: true } } } } } },
    },
  });
  if (!question) return;
  const curriculum = question.lesson.section.curriculum;
  const routes = await prisma.telegramQuestionRoute.findMany({
    where: {
      isActive: true,
      curriculumId: curriculum.id,
      subject: curriculum.subject,
      bot: { isActive: true, type: "questions", courseId: curriculum.courseId },
      group: { isActive: true },
    },
    select: { botId: true, groupId: true, group: { select: { chatId: true } }, bot: { select: { tokenEncrypted: true } } },
    take: 20,
  });
  const studentName = [question.user.firstName, question.user.lastName].filter(Boolean).join(" ") || "طالب";
  const text = [
    `❓ سؤال طالب جديد`,
    `الطالب: ${sanitizeTelegramText(studentName, 120)}`,
    `المنهج: ${sanitizeTelegramText(curriculum.name, 120)}`,
    `القسم: ${sanitizeTelegramText(question.lesson.section.title, 140)}`,
    `الدرس: ${sanitizeTelegramText(question.lesson.title, 160)}`,
    "",
    sanitizeTelegramText(question.content, 2600),
  ].join("\n");
  for (const route of routes) {
    const token = telegramTokenFromEncrypted(route.bot.tokenEncrypted);
    if (!token) continue;
    const dispatch = await prisma.telegramQuestionDispatch.create({ data: { botId: route.botId, groupId: route.groupId, questionId }, select: { id: true } });
    const sent = await telegramApi<{ message_id: number }>(token, "sendMessage", {
      chat_id: route.group.chatId,
      text,
      reply_markup: { inline_keyboard: [[{ text: "إخفاء السؤال", callback_data: `qh:${dispatch.id}` }, { text: "حذف السؤال", callback_data: `qd:${dispatch.id}` }]] },
    });
    if (sent.ok && sent.result?.message_id) await prisma.telegramQuestionDispatch.update({ where: { id: dispatch.id }, data: { telegramMessageId: String(sent.result.message_id) } });
    else await prisma.telegramQuestionDispatch.delete({ where: { id: dispatch.id } }).catch(() => undefined);
  }
}
