const clean = (value: string | undefined) => value?.trim() || undefined;

export const siteConfig = {
  siteUrl: clean(process.env.NEXT_PUBLIC_SITE_URL) ?? "https://ghasham1.cc",
  storeUrl: clean(process.env.NEXT_PUBLIC_STORE_URL) ?? "https://ghasham1.com",
  supportEmail: clean(process.env.NEXT_PUBLIC_SUPPORT_EMAIL),
  searchVerification: {
    google: clean(process.env.GOOGLE_SITE_VERIFICATION) ?? clean(process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION),
    bing: clean(process.env.BING_SITE_VERIFICATION) ?? clean(process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION),
  },
  social: {
    telegram: clean(process.env.NEXT_PUBLIC_TELEGRAM_URL),
    whatsapp: clean(process.env.NEXT_PUBLIC_WHATSAPP_URL),
    x:
      clean(process.env.NEXT_PUBLIC_X_URL) ??
      clean(process.env.NEXT_PUBLIC_TWITTER_URL),
    snapchat: clean(process.env.NEXT_PUBLIC_SNAPCHAT_URL),
  },
} as const;

export type SocialKey = keyof typeof siteConfig.social;
