import { requireAdminUser } from "@/lib/admin";
import prisma from "@/lib/prisma";
import AdminSidebar, {
  type AdminSidebarCourse,
} from "@/components/admin/AdminSidebar";
import { PermissionsProvider } from "@/components/admin/PermissionsProvider";

export default async function AdminPanelLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, permissions } = await requireAdminUser();

  const courses: AdminSidebarCourse[] = permissions.can("COURSES_VIEW")
    ? await prisma.availableCourses.findMany({
        orderBy: [{ isActive: "desc" }, { shortCode: "asc" }],
        select: { id: true, shortCode: true, isActive: true },
      })
    : [];

  return (
    <PermissionsProvider
      isAdmin={user.isAdmin}
      permissionsHex={user.permissions}
    >
      <div className="admin-shell min-h-screen bg-background text-foreground">
        <AdminSidebar user={user} courses={courses} />
        <main className="min-w-0 px-4 py-6 sm:px-6 lg:mr-[300px] lg:px-8 lg:py-8">
          <div className="mx-auto w-full max-w-[1500px]">{children}</div>
        </main>
      </div>
    </PermissionsProvider>
  );
}
