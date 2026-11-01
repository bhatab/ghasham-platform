import prisma from "@/lib/prisma";
import type { Prisma } from "@/app/generated/prisma/client";

export function maskPhoneForLog(phone: string | null | undefined): string | null {
  const value = String(phone ?? "").trim();
  if (!value) return null;
  return `***${value.slice(-4)}`;
}

/**
 * Internal logger to track system events.
 * Logs are saved to the AuditLog table in the database for monitoring and security.
 *
 * @param action The event action name (e.g., LOGIN_FAILED, PAYMENT_SUCCESS).
 * @param metadata Additional data related to the event.
 */
export async function logEvent(
  action: string,
  metadata: Prisma.InputJsonObject = {},
) {
  if (process.env.NODE_ENV === "development") {
    console.info(`[SYSTEM-LOG]: ${action}`);
  }

  try {
    await prisma.auditLog.create({
      data: { action, metadata },
    });
  } catch (error) {
    // Audit logging must not prevent authentication or protected-file delivery.
    console.error("[SYSTEM-LOG]: unable to persist audit event", error);
  }
}
