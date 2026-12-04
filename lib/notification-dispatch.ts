import "server-only";

import prisma from "@/lib/prisma";
import { sendWebPush } from "@/lib/web-push";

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
    const users = notification.targetUserId
      ? [{ id: notification.targetUserId }]
      : await prisma.user.findMany({ where: { isActive: true, isAdmin: false, permissions: "0", deletionScheduledFor: null }, select: { id: true } });
    await prisma.notificationRecipient.createMany({ data: users.map((user) => ({ notificationId: item.id, userId: user.id })), skipDuplicates: true });
    const recipients = await prisma.notificationRecipient.findMany({ where: { notificationId: item.id, pushSentAt: null }, select: { id: true, userId: true, user: { select: { preferredLocale: true } } } });
    for (const recipient of recipients) {
      let deliveredPush = false;
      const subscriptions = await prisma.pushSubscription.findMany({ where: { userId: recipient.userId }, select: { id: true, endpoint: true, p256dh: true, auth: true } });
      for (const subscription of subscriptions) {
        try { await sendWebPush(subscription, { title: recipient.user.preferredLocale === "en" ? notification.titleEn : notification.titleAr, body: recipient.user.preferredLocale === "en" ? notification.bodyEn : notification.bodyAr, url: "/notifications" }); deliveredPush = true; }
        catch (error) {
          const status = error && typeof error === "object" && "statusCode" in error ? Number(error.statusCode) : 0;
          if (status === 404 || status === 410) await prisma.pushSubscription.delete({ where: { id: subscription.id } }).catch(() => undefined);
        }
      }
      if (deliveredPush) await prisma.notificationRecipient.update({ where: { id: recipient.id }, data: { pushSentAt: new Date() } });
    }
    await prisma.appNotification.update({ where: { id: item.id }, data: { sentAt: new Date() } });
  }
}
