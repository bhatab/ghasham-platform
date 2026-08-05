"use client";

import { login } from "@/actions/auth";
import { useState } from "react";
import { useTranslations } from "next-intl";

export function LoginForm() {
  const t = useTranslations("Login");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (formData: FormData) => {
    setError(null);
    const result = await login(formData);

    if (result?.error) {
      setError(result.error); // ستظهر الرسالة مترجمة جاهزة (عربي أو إنجليزي)
    } else if (result?.success) {
      window.location.href = "/"; // التوجيه بعد النجاح
    }
  };

  return (
    <form action={handleSubmit} className="flex flex-col gap-4">
      {error && <p className="text-red-500">{error}</p>}

      <input type="text" name="phone" placeholder={t("phonePlaceholder")} />
      <input type="password" name="password" placeholder={t("passwordPlaceholder")} />

      <button type="submit">{t("submit")}</button>
    </form>
  );
}
