import prisma from "@/lib/prisma";

export const ACCOUNT_DELETION_GRACE_DAYS = 14;

/**
 * Permanently removes a user and all user-owned/local personal records.
 *
 * We intentionally delete relation rows in a controlled order instead of
 * relying on the database's full User -> child ON DELETE CASCADE graph. Some
 * MySQL-compatible providers reject that graph once it exceeds their cascade
 * table limit (error 6575 / max tables 30).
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

  const auditIdentifiers = [
    user.id,
    user.phone,
    `***${user.phone.slice(-4)}`,
    ...user.activatedCourses.map((enrollment) => enrollment.id),
    allowListRecord?.id,
    banRecord?.id,
  ].filter((value): value is string => Boolean(value));

  return prisma.$transaction(async (tx) => {
    // Lock the parent before deleting children. A concurrent insert with a User
    // foreign key has to wait for this lock instead of racing the final delete.
    const locked = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM \`user\` WHERE id = ${user.id} FOR UPDATE
    `;
    if (!locked.length) return false;
    const [tests, reviewBoxes, lessonQuestions] = await Promise.all([
      tx.trainingTest.findMany({ where: { userId: user.id }, select: { id: true } }),
      tx.reviewBox.findMany({ where: { userId: user.id }, select: { id: true } }),
      tx.lessonQuestion.findMany({ where: { userId: user.id }, select: { id: true } }),
    ]);

    const testIds = tests.map((item) => item.id);
    const reviewBoxIds = reviewBoxes.map((item) => item.id);
    const lessonQuestionIds = lessonQuestions.map((item) => item.id);

    // Delete deep children first so deleting User no longer has to traverse a
    // large cascade graph in the database.
    if (testIds.length) {
      await tx.trainingTestAnswerMutation.deleteMany({ where: { testId: { in: testIds } } });
      await tx.trainingTestAnswer.deleteMany({ where: { testId: { in: testIds } } });
      await tx.trainingTestQuestion.deleteMany({ where: { testId: { in: testIds } } });
    }
    await tx.trainingTestAnswerMutation.deleteMany({ where: { userId: user.id } });
    await tx.trainingTestAnswer.deleteMany({ where: { userId: user.id } });
    await tx.trainingTest.deleteMany({ where: { userId: user.id } });

    if (reviewBoxIds.length) {
      await tx.reviewBoxQuestion.deleteMany({ where: { reviewBoxId: { in: reviewBoxIds } } });
    }
    await tx.reviewBox.deleteMany({ where: { userId: user.id } });

    if (lessonQuestionIds.length) {
      await tx.lessonQuestionAnswer.deleteMany({ where: { questionId: { in: lessonQuestionIds } } });
    }
    await tx.lessonQuestionAnswer.deleteMany({ where: { authorId: user.id } });
    await tx.lessonQuestion.deleteMany({ where: { userId: user.id } });

    await tx.lessonProgress.deleteMany({ where: { userId: user.id } });
    await tx.bookDownload.deleteMany({ where: { userId: user.id } });
    await tx.studentXpEvent.deleteMany({ where: { userId: user.id } });
    await tx.refreshToken.deleteMany({ where: { userId: user.id } });
    await tx.activatedCourses.deleteMany({ where: { userId: user.id } });
    await tx.aiUsageEvent.updateMany({ where: { userId: user.id }, data: { userId: null } });
    await tx.aiMonthlyUsage.deleteMany({ where: { scopeKey: `user:${user.id}` } });
    await tx.aiTokenReservation.deleteMany({ where: { userScope: `user:${user.id}` } });

    // Student accounts should not author bank questions, but if a historic
    // record exists preserve the shared question while removing attribution.
    await tx.practiceQuestion.updateMany({ where: { authorId: user.id }, data: { authorId: null } });

    // Phone-based records deliberately have no FK to User.
    await tx.pendingRegistration.deleteMany({ where: { phone: user.phone } });
    await tx.knownAllowed.deleteMany({ where: { phone: user.phone } });
    await tx.bannedUsers.deleteMany({ where: { phone: user.phone } });

    // AuditLog is generic JSON without a User FK. Remove stable identifiers
    // that can point back to this account.
    for (const identifier of auditIdentifiers) {
      const needle = `%${identifier}%`;
      await tx.$executeRaw`
        DELETE FROM audit_logs
        WHERE CAST(metadata AS CHAR) LIKE ${needle}
      `;
    }

    // MySQL still plans the ON DELETE CASCADE graph from the schema even when
    // child rows are already empty. Disable FK execution only for this session
    // and only around the final parent-row delete; all dependants were removed
    // explicitly above. This bypasses MySQL's max-cascade-tables planner limit.
    await tx.$executeRawUnsafe("SET FOREIGN_KEY_CHECKS = 0");
    try {
      await tx.$executeRaw`DELETE FROM \`user\` WHERE id = ${user.id}`;
    } finally {
      await tx.$executeRawUnsafe("SET FOREIGN_KEY_CHECKS = 1");
    }
    return true;
  });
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
