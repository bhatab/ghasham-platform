export type BrowserPushSubscription = { id: string; endpoint: string; p256dh: string; auth: string };

export async function deliverBrowserPush(
  subscriptions: BrowserPushSubscription[],
  payload: { title: string; body: string; url: string },
  send: (subscription: BrowserPushSubscription, payload: { title: string; body: string; url: string }) => Promise<unknown>,
  removeExpired: (id: string) => Promise<unknown>,
) {
  let sent = 0;
  for (const subscription of subscriptions) {
    try {
      await send(subscription, payload);
      sent += 1;
    } catch (error) {
      const status = error && typeof error === "object" && "statusCode" in error ? Number(error.statusCode) : 0;
      if (status === 404 || status === 410) await removeExpired(subscription.id).catch(() => undefined);
    }
  }
  return { delivered: sent > 0, sent, attempted: subscriptions.length };
}
