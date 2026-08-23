import prisma from "@/lib/prisma";

const TTL_MS = 30 * 60 * 1_000;

export interface PendingRegistrationData {
  firstName: string;
  lastName: string;
  courseId: string;
  step: number;
}

export async function savePendingRegistration(
  phone: string,
  data: PendingRegistrationData,
  preserveExpiry = false,
) {
  const current = preserveExpiry
    ? await prisma.pendingRegistration.findUnique({ where: { phone }, select: { expiresAt: true } })
    : null;
  const expiresAt = current?.expiresAt && current.expiresAt > new Date()
    ? current.expiresAt
    : new Date(Date.now() + TTL_MS);

  await prisma.pendingRegistration.upsert({
    where: { phone },
    create: {
      phone,
      firstName: data.firstName || null,
      lastName: data.lastName || null,
      courseIds: data.courseId,
      step: data.step,
      expiresAt,
    },
    update: {
      firstName: data.firstName || null,
      lastName: data.lastName || null,
      courseIds: data.courseId,
      step: data.step,
      expiresAt,
    },
  });
}

export async function getPendingRegistration(phone: string): Promise<PendingRegistrationData | null> {
  const record = await prisma.pendingRegistration.findUnique({ where: { phone } });
  if (!record) return null;
  if (record.expiresAt <= new Date()) {
    await prisma.pendingRegistration.delete({ where: { phone } }).catch(() => undefined);
    return null;
  }
  return {
    firstName: record.firstName ?? "",
    lastName: record.lastName ?? "",
    courseId: record.courseIds,
    step: record.step,
  };
}

export async function refreshPendingRegistration(phone: string): Promise<boolean> {
  const result = await prisma.pendingRegistration.updateMany({
    where: { phone, expiresAt: { gt: new Date() } },
    data: { expiresAt: new Date(Date.now() + TTL_MS) },
  });
  return result.count > 0;
}

export async function deletePendingRegistration(phone: string) {
  await prisma.pendingRegistration.deleteMany({ where: { phone } });
}
