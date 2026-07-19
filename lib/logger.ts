import prisma from "@/lib/prisma";

/**
 * Internal logger to track system events.
 * Logs are saved to the AuditLog table in the database for monitoring and security.
 *
 * @param action The event action name (e.g., LOGIN_FAILED, PAYMENT_SUCCESS).
 * @param metadata Additional data related to the event.
 */
export async function logEvent(
  action: string,
  metadata: Record<string, any> = {},
) {
  try {
    await prisma.auditLog.create({
      data: {
        action,
        metadata: metadata,
      },
    });
  } catch (error) {
    console.error(
      `[SYSTEM-LOG-ERROR]: Failed to save log to DB. Action: ${action}`,
      error,
    );

    const fallbackLog = {
      action,
      ...metadata,
      timestamp: new Date().toISOString(),
    };
    console.log(`[SYSTEM-LOG-FALLBACK]: ${JSON.stringify(fallbackLog)}`);
  }
}
