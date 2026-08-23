const clean = (value: string | undefined) => value?.trim() || undefined;

export const siteConfig = {
  siteUrl: clean(process.env.NEXT_PUBLIC_SITE_URL) ?? "https://ghasham1.cc",
  storeUrl: clean(process.env.NEXT_PUBLIC_STORE_URL) ?? "https://ghasham1.com",
  supportEmail: clean(process.env.NEXT_PUBLIC_SUPPORT_EMAIL),
  social: {
    telegram: clean(process.env.NEXT_PUBLIC_TELEGRAM_URL) ?? "https://t.me/ghasham_1",
    whatsapp: clean(process.env.NEXT_PUBLIC_WHATSAPP_URL),
    x:
      clean(process.env.NEXT_PUBLIC_X_URL) ??
      clean(process.env.NEXT_PUBLIC_TWITTER_URL),
    snapchat: clean(process.env.NEXT_PUBLIC_SNAPCHAT_URL),
  },
} as const;

export type SocialKey = keyof typeof siteConfig.social;
