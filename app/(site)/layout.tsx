import { redirect } from "next/navigation";

import { getCurrentUser } from "@/lib/auth";
import Header from "@/components/header";
import Footer from "@/components/Footer";
import { PageTransition } from "@/components/PageTransition";
import ProductTour from "@/components/onboarding/ProductTour";
import { OfflineServiceWorker } from "@/components/OfflineServiceWorker";
import { OfflineAttemptSync } from "@/components/OfflineAttemptSync";
import { getSelectedCourse } from "@/lib/courses";
import { NotificationPermissionPrompt } from "@/components/notifications/NotificationPermissionPrompt";
import { hasTeacherAssignment } from "@/lib/teacher-access";

export default async function SiteLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  const isStudent = Boolean(user && !user.isAdmin && user.permissions === "0");
  const [{ selectedCourse }, isTeacher] = user
    ? await Promise.all([getSelectedCourse(user), hasTeacherAssignment(user.phone)])
    : [{ selectedCourse: null }, false];

  if (user?.mustChangePassword) redirect("/change-password");
  if (isStudent && selectedCourse && user && !user.onboardingCompletedAt) redirect("/onboarding");

  return (
    <div className={`flex min-h-screen flex-col bg-background text-foreground ${user && selectedCourse ? "pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-0" : ""}`}>
      <Header user={user} hasActiveCourse={Boolean(selectedCourse)} isTeacher={isTeacher} />
      <OfflineServiceWorker enabled={Boolean(user && selectedCourse)} />
      <OfflineAttemptSync enabled={Boolean(user && selectedCourse)} />
      <div className="flex-1"><PageTransition>{children}</PageTransition></div>
      <Footer />
      {isStudent && selectedCourse && user && user.onboardingCompletedAt && !user.tourCompletedAt && (
        <ProductTour firstName={user.firstName} gender={user.gender} />
      )}
      {isStudent && selectedCourse && user?.onboardingCompletedAt && <NotificationPermissionPrompt userId={user.id} />}
    </div>
  );
}
