import "server-only";

import type { Prisma } from "@/app/generated/prisma/client";

import prisma from "@/lib/prisma";
import {
  PAPER_TEST_CODE_SPACE,
} from "@/lib/paper-test-code-shared";

export {
  PAPER_TEST_CODE_SPACE,
  formatPaperTestCode,
} from "@/lib/paper-test-code-shared";

const PAPER_TEST_CODE_SPACE_BIGINT = BigInt(PAPER_TEST_CODE_SPACE);

async function lockPaperCodeAllocator(
  tx: Prisma.TransactionClient,
  userId: string,
) {
  // Atomic no-op update intentionally acquires the user's row lock.
  // Allocations for one student are serialized so two simultaneous
  // paper-test creations cannot receive the same active code.
  await tx.user.update({
    where: { id: userId },
    data: {
      paperCodeCursor: {
        increment: 0n,
      },
    },
    select: {
      id: true,
    },
  });
}

async function nextPaperCodeCandidate(
  tx: Prisma.TransactionClient,
  userId: string,
) {
  const state = await tx.user.update({
    where: { id: userId },
    data: {
      paperCodeCursor: {
        increment: 1n,
      },
    },
    select: {
      paperCodeCursor: true,
    },
  });

  return Number(
    (state.paperCodeCursor - 1n) %
      PAPER_TEST_CODE_SPACE_BIGINT,
  );
}

export async function allocatePaperTestCode(
  tx: Prisma.TransactionClient,
  userId: string,
  options: {
    allocatorLocked?: boolean;
  } = {},
) {
  if (!options.allocatorLocked) {
    await lockPaperCodeAllocator(tx, userId);
  }

  // 000000..999999 = exactly one million values per student.
  // After the cursor wraps, a candidate can be reused only if no
  // ACTIVE paper test currently owns that code for this student.
  for (
    let attempt = 0;
    attempt < PAPER_TEST_CODE_SPACE;
    attempt += 1
  ) {
    const candidate = await nextPaperCodeCandidate(tx, userId);

    const activeOwner = await tx.trainingTest.findFirst({
      where: {
        userId,
        deliveryMode: "paper",
        status: "active",
        paperCode: candidate,
      },
      select: {
        id: true,
      },
    });

    if (!activeOwner) {
      return candidate;
    }
  }

  throw new Error("PAPER_TEST_CODE_SPACE_EXHAUSTED");
}

export async function ensurePaperTestCode(
  testId: string,
  userId: string,
) {
  return prisma.$transaction(async (tx) => {
    await lockPaperCodeAllocator(tx, userId);

    const test = await tx.trainingTest.findFirst({
      where: {
        id: testId,
        userId,
      },
      select: {
        id: true,
        deliveryMode: true,
        paperCode: true,
      },
    });

    if (!test || test.deliveryMode !== "paper") {
      return null;
    }

    if (test.paperCode !== null) {
      return test.paperCode;
    }

    const paperCode = await allocatePaperTestCode(tx, userId, {
      allocatorLocked: true,
    });

    await tx.trainingTest.update({
      where: {
        id: test.id,
      },
      data: {
        paperCode,
      },
    });

    return paperCode;
  });
}
