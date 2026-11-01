import { decrypt } from "@/lib/crypto";
import { getSiteUrl } from "@/lib/seo";

const TELEGRAM_TIMEOUT_MS = 10_000;

export type TelegramApiResult<T = unknown> = { ok: boolean; result?: T; description?: string };

export function normalizeTelegramUsername(value: string) {
  const username = value.trim().replace(/^@+/, "").toLowerCase();
  return /^[a-z0-9_]{5,32}$/i.test(username) ? username : null;
}

export function sanitizeTelegramText(value: unknown, max = 3000) {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, max);
}

export function telegramTokenFromEncrypted(value: string) {
  return decrypt(value);
}

export async function telegramApi<T = unknown>(token: string, method: string, payload: Record<string, unknown> = {}): Promise<TelegramApiResult<T>> {
  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
      cache: "no-store",
      signal: AbortSignal.timeout(TELEGRAM_TIMEOUT_MS),
    });
    const data = await response.json().catch(() => null) as TelegramApiResult<T> | null;
    return data ?? { ok: false, description: `HTTP ${response.status}` };
  } catch (error) {
    return { ok: false, description: error instanceof Error ? error.message : String(error) };
  }
}

export async function setTelegramWebhook(token: string, botId: string, secret: string) {
  const url = new URL(`/api/webhooks/telegram/${botId}`, getSiteUrl()).toString();
  return telegramApi(token, "setWebhook", {
    url,
    secret_token: secret,
    allowed_updates: ["message", "callback_query", "my_chat_member"],
    drop_pending_updates: false,
  });
}

export async function deleteTelegramWebhook(token: string) {
  return telegramApi(token, "deleteWebhook", { drop_pending_updates: false });
}

export async function isTelegramGroupAdmin(token: string, chatId: string, userId: string) {
  const response = await telegramApi<{ status?: string }>(token, "getChatMember", { chat_id: chatId, user_id: userId });
  return response.ok && ["administrator", "creator"].includes(response.result?.status ?? "");
}
