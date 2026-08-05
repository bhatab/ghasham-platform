import { cookies } from "next/headers";
import { getCurrentUser } from "@/lib/auth";
import Header from "@/components/Header";
import Footer from "@/components/Footer";

export default async function SiteLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  const cookieStore = await cookies();
  const themeCookie = cookieStore.get("theme")?.value || "system";

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Header user={user} />
      <main className="flex-1">{children}</main>
      <Footer />
    </div>
  );
}
