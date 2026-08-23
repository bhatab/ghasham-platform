import { getCurrentUser } from "@/lib/auth";
import Header from "@/components/Header";
import Footer from "@/components/Footer";

export default async function SiteLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Header user={user} />
      <div className="flex-1">{children}</div>
      <Footer />
    </div>
  );
}
