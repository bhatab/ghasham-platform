import arMessages from "@/messages/ar.json";
import enMessages from "@/messages/en.json";

type BootstrapLocale = "ar" | "en";

function readLocaleCookie(): BootstrapLocale {
  if (typeof document === "undefined") return "ar";
  const locale = document.cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith("locale="))
    ?.slice("locale=".length);
  return locale === "en" ? "en" : "ar";
}

export function getGlobalErrorMessages() {
  const locale = readLocaleCookie();
  return {
    locale,
    messages: locale === "en" ? enMessages.GlobalError : arMessages.GlobalError,
  };
}
