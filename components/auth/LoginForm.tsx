"use client";

import { loginAction } from "@/utils/auth";
import { useState } from "react";

export function LoginForm() {
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (formData: FormData) => {
    setError(null);
    const result = await loginAction(formData);

    if (result?.error) {
      setError(result.error); // ستظهر الرسالة مترجمة جاهزة (عربي أو إنجليزي)
    } else if (result?.success) {
      window.location.href = "/dashboard"; // التوجيه بعد النجاح
    }
  };

  return (
    <form action={handleSubmit} className="flex flex-col gap-4">
      {error && <p className="text-red-500">{error}</p>}

      <input type="text" name="phone" placeholder="رقم الجوال" />
      <input type="password" name="password" placeholder="كلمة المرور" />

      <button type="submit">تسجيل الدخول</button>
    </form>
  );
}
