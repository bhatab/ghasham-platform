import { redirect } from "next/navigation";

import { getCurrentUser } from "@/lib/auth";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { PageTransition } from "@/components/PageTransition";
import ProductTour from "@/components/onboarding/ProductTour";

export default async function SiteLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  const isStudent = Boolean(user && !user.isAdmin && user.permissions === "0");

  if (user?.mustChangePassword) redirect("/change-password");
  if (isStudent && user && !user.onboardingCompletedAt) redirect("/onboarding");

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Header user={user} />
      <div className="flex-1"><PageTransition>{children}</PageTransition></div>
      <Footer />
      {isStudent && user && user.onboardingCompletedAt && !user.tourCompletedAt && (
        <ProductTour firstName={user.firstName} gender={user.gender} />
      )}
    </div>
  );
}
