import SignupForm from "@/components/auth/SignupForm";
import { getTranslations } from "next-intl/server";

export default async function SignupPage() {
  const t = await getTranslations("Signup");
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-24">
      <h1 className="text-2xl font-bold mb-4">{t("title")}</h1>
      <SignupForm />
    </main>
  );
}
