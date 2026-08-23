import prisma from "@/lib/prisma";

export const ACCOUNT_DELETION_GRACE_DAYS = 14;

/**
 * Permanently removes a user and local personal records that are not linked
 * by a foreign key. User-owned tables are removed by ON DELETE CASCADE.
 */
export async function permanentlyDeleteUser(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      phone: true,
      activatedCourses: { select: { id: true } },
    },
  });
  if (!user) return false;

  const [allowListRecord, banRecord] = await Promise.all([
    prisma.knownAllowed.findUnique({ where: { phone: user.phone }, select: { id: true } }),
    prisma.bannedUsers.findUnique({ where: { phone: user.phone }, select: { id: true } }),
  ]);

  // AuditLog is intentionally generic JSON without a User FK. Include every
  // stable local identifier that can point back to this account.
  const auditIdentifiers = [
    user.id,
    user.phone,
    ...user.activatedCourses.map((enrollment) => enrollment.id),
    allowListRecord?.id,
    banRecord?.id,
  ].filter((value): value is string => Boolean(value));

  await prisma.$transaction(async (tx) => {
    for (const identifier of auditIdentifiers) {
      const needle = `%${identifier}%`;
      await tx.$executeRaw`
        DELETE FROM audit_logs
        WHERE CAST(metadata AS CHAR) LIKE ${needle}
      `;
    }

    // These tables contain phone-based personal data but intentionally do not
    // reference User with a foreign key.
    await tx.pendingRegistration.deleteMany({ where: { phone: user.phone } });
    await tx.knownAllowed.deleteMany({ where: { phone: user.phone } });
    await tx.bannedUsers.deleteMany({ where: { phone: user.phone } });

    // Refresh tokens, enrollments, downloads, lesson progress, questions and
    // answers are all deleted by the schema's ON DELETE CASCADE relations.
    await tx.user.delete({ where: { id: user.id } });
  });

  return true;
}

export async function purgeDueDeletedAccounts(limit = 100) {
  const due = await prisma.user.findMany({
    where: { deletionScheduledFor: { lte: new Date() } },
    select: { id: true },
    orderBy: { deletionScheduledFor: "asc" },
    take: Math.min(Math.max(limit, 1), 500),
  });

  let deleted = 0;
  for (const user of due) {
    if (await permanentlyDeleteUser(user.id)) deleted += 1;
  }

  return { deleted };
}
