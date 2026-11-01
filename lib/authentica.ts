import { telegramApi, telegramTokenFromEncrypted } from "@/lib/telegram";
import prisma from "@/lib/prisma";

const BALANCE_URL = "https://api.authentica.sa/api/v2/balance";
const DEFAULT_LOW_BALANCE_THRESHOLD = 1_000;

export type AuthenticaBalanceResult = {
  balance: number | null;
  configured: boolean;
};

export async function getAuthenticaBalance(): Promise<AuthenticaBalanceResult> {
  const apiKey = process.env.AUTHENTICA_API_KEY;
  if (!apiKey) return { balance: null, configured: false };
  try {
    const response = await fetch(BALANCE_URL, {
      headers: { Accept: "application/json", "X-Authorization": apiKey },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) return { balance: null, configured: true };
    const payload = (await response.json()) as { data?: { balance?: number } };
    const balance = Number(payload.data?.balance);
    if (!Number.isFinite(balance)) return { balance: null, configured: true };
    return { balance, configured: true };
  } catch {
    return { balance: null, configured: true };
  }
}

export async function notifySupervisorBots(message: string) {
  const bots = await prisma.telegramBot.findMany({
    where: { type: "supervisor", isActive: true },
    select: { id: true, tokenEncrypted: true },
  });
  await Promise.all(
    bots.map(async (bot) => {
      const token = telegramTokenFromEncrypted(bot.tokenEncrypted);
      if (!token) return;
      const chats = await prisma.telegramBotGroup.findMany({
        where: { botId: bot.id, isActive: true },
        select: { chatId: true },
      });
      await Promise.all(
        chats.map((chat) =>
          telegramApi(token, "sendMessage", {
            chat_id: chat.chatId,
            text: message,
            parse_mode: "HTML",
          }),
        ),
      );
    }),
  );
}

export async function checkAuthenticaBalanceAndAlert() {
  const result = await getAuthenticaBalance();
  const threshold = Number(
    process.env.AUTHENTICA_LOW_BALANCE_THRESHOLD ??
      DEFAULT_LOW_BALANCE_THRESHOLD,
  );
  if (
    result.balance === null ||
    !Number.isFinite(threshold) ||
    result.balance >= threshold
  )
    return result;
  await notifySupervisorBots(
    `⚠️ <b>تنبيه انخفاض رصيد الرسائل</b>\n\nالرصيد الحالي: <b>${result.balance.toLocaleString("en-US")}</b> نقطة\nالحد المحدد: <b>${threshold.toLocaleString("en-US")}</b> نقطة`,
  );
  return result;
}
