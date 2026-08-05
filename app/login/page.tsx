import { LoginForm } from "@/components/auth/LoginForm";
import { getTranslations } from "next-intl/server";

export default async function LoginPage() {
  const t = await getTranslations("Login");
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-24">
      <h1 className="text-2xl font-bold mb-4">{t("title")}</h1>
      <LoginForm />
    </main>
  );
}
