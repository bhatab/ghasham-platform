import type { ReactNode } from "react";
import { requireAdminUser } from "@/lib/admin";
import AdminSidebar from "@/components/admin/AdminSidebar";
import { PermissionsProvider } from "@/components/admin/PermissionsProvider";
import { getLocale } from "next-intl/server";
import { PageTransition } from "@/components/PageTransition";
import { AdminFormEnhancer } from "@/components/admin/AdminFormEnhancer";
import { redirect } from "next/navigation";

export default async function AdminPanelLayout({
  children,
}: {
  children: ReactNode;
}) {
  const [{ user }, locale] = await Promise.all([requireAdminUser(), getLocale()]);
  if (user.mustChangePassword) redirect("/change-password");

  return (
    <PermissionsProvider
      isAdmin={user.isAdmin}
      permissionsHex={user.permissions}
    >
      <div className="admin-shell min-h-screen bg-background text-foreground">
        <AdminFormEnhancer />
        <AdminSidebar user={user} />
        <main className={`min-w-0 px-4 py-6 sm:px-6 lg:px-8 lg:py-8 ${locale === "ar" ? "lg:mr-[280px]" : "lg:ml-[280px]"}`}>
          <div className="mx-auto w-full max-w-[1500px]"><PageTransition>{children}</PageTransition></div>
        </main>
      </div>
    </PermissionsProvider>
  );
}
