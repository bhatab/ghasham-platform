import { cookies } from "next/headers";
import { getRequestConfig } from "next-intl/server";

export default getRequestConfig(async () => {
  const store = await cookies();
  const requestedLocale = store.get("locale")?.value;
  const locale = requestedLocale === "en" ? "en" : "ar";

  return {
    locale,
    messages: (await import(`@/messages/${locale}.json`)).default,
  };
});
