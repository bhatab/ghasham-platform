import "server-only";

import prisma from "@/lib/prisma";
import { sendWebPush } from "@/lib/web-push";
import { deliverBrowserPush } from "@/features/notifications/model/browser-push-delivery";

export async function dispatchDueNotifications() {
  const now = new Date();
  const due = await prisma.appNotification.findMany({
    where: { sentAt: null, scheduledAt: { lte: now }, OR: [{ dispatchClaimedAt: null }, { dispatchClaimedAt: { lt: new Date(now.getTime() - 5 * 60_000) } }] },
    select: { id: true }, take: 20, orderBy: { scheduledAt: "asc" },
  });
  for (const item of due) {
    const claim = await prisma.appNotification.updateMany({ where: { id: item.id, sentAt: null, OR: [{ dispatchClaimedAt: null }, { dispatchClaimedAt: { lt: new Date(now.getTime() - 5 * 60_000) } }] }, data: { dispatchClaimedAt: now } });
    if (!claim.count) continue;
    const notification = await prisma.appNotification.findUnique({ where: { id: item.id } });
    if (!notification) continue;
    const eligible = { isActive: true, isAdmin: false, permissions: "0", deletionScheduledFor: null } as const;
    const users = await prisma.user.findMany({ where: { ...eligible, ...(notification.targetUserId ? { id: notification.targetUserId } : {}) }, select: { id: true } });
    await prisma.notificationRecipient.createMany({ data: users.map((user) => ({ notificationId: item.id, userId: user.id })), skipDuplicates: true });
    const recipients = await prisma.notificationRecipient.findMany({ where: { notificationId: item.id, pushSentAt: null }, select: { id: true, userId: true, user: { select: { preferredLocale: true } } } });
    for (const recipient of recipients) {
      const subscriptions = await prisma.pushSubscription.findMany({ where: { userId: recipient.userId }, select: { id: true, endpoint: true, p256dh: true, auth: true } });
      const push = await deliverBrowserPush(subscriptions, { title: recipient.user.preferredLocale === "en" ? notification.titleEn : notification.titleAr, body: recipient.user.preferredLocale === "en" ? notification.bodyEn : notification.bodyAr, url: "/notifications" }, sendWebPush, (id) => prisma.pushSubscription.delete({ where: { id } }));
      if (push.delivered) await prisma.notificationRecipient.update({ where: { id: recipient.id }, data: { pushSentAt: new Date() } });
    }
    await prisma.appNotification.update({ where: { id: item.id }, data: { sentAt: new Date() } });
  }
}
