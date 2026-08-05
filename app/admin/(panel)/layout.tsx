import { requireAdminUser } from "@/lib/admin";
import prisma from "@/lib/prisma";
import AdminSidebar from "@/components/admin/AdminSidebar";
import AdminHeader from "@/components/admin/AdminHeader";

export default async function AdminPanelLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, permissions } = await requireAdminUser();
  const courses = await prisma.availableCourses.findMany({
    orderBy: [{ isActive: "desc" }, { shortCode: "asc" }],
    select: {
      id: true,
      shortCode: true,
      isActive: true,
    },
  });

  return (
    <main className="bg-slate-50 text-slate-900">
      <AdminHeader user={user} />

      <div className="container mx-auto grid min-h-[calc(100vh-14rem)] gap-6 px-4 py-6 lg:grid-cols-[280px_1fr]">
        <AdminSidebar
          courses={courses}
          currentUser={user}
          permissions={permissions}
        />

        <div className="rounded-[2rem] border border-border/70 bg-white p-6 shadow-sm">
          {children}
        </div>
      </div>

      <footer className="border-t border-border/70 bg-slate-950 text-slate-200">
        <div className="container mx-auto flex flex-col gap-3 px-4 py-5 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} نظام إدارة الأدمن</p>
          <p className="text-muted-foreground">
            هذه الصفحة مصممة كنظام مؤقت لإدارة الطلاب والكتب.
          </p>
        </div>
      </footer>
    </main>
  );
}
