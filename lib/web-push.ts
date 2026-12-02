import "server-only";

import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import * as webpush from "web-push";

import { adminVideoUploadRoot } from "@/lib/admin-video-uploads";

let keysPromise: Promise<{ publicKey: string; privateKey: string }> | null = null;
async function getKeys() {
  if (!keysPromise) keysPromise = (async () => {
    const keyPath = path.join(path.dirname(adminVideoUploadRoot), "web-push-vapid.json");
    try { return JSON.parse(await readFile(keyPath, "utf8")) as { publicKey: string; privateKey: string }; }
    catch {
      const keys = webpush.generateVAPIDKeys();
      await mkdir(path.dirname(keyPath), { recursive: true, mode: 0o700 });
      await writeFile(keyPath, JSON.stringify(keys), { mode: 0o600, flag: "wx" }).catch(async () => undefined);
      return JSON.parse(await readFile(keyPath, "utf8")) as typeof keys;
    }
  })();
  return keysPromise;
}

export async function getVapidPublicKey() { return (await getKeys()).publicKey; }

export async function sendWebPush(subscription: { endpoint: string; p256dh: string; auth: string }, payload: unknown) {
  const keys = await getKeys();
  const origin = process.env.NEXT_PUBLIC_SITE_URL || "https://ghasham.com";
  webpush.setVapidDetails(`mailto:admin@${new URL(origin).hostname}`, keys.publicKey, keys.privateKey);
  return webpush.sendNotification({ endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } }, JSON.stringify(payload));
}

export function hashPushEndpoint(endpoint: string) { return createHash("sha256").update(endpoint).digest("hex"); }
