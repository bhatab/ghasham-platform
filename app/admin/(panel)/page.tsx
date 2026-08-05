import { requireAdminUser } from "@/lib/admin";
import prisma from "@/lib/prisma";

export default async function AdminDashboardPage() {
  const { user } = await requireAdminUser();

  const [totalUsers, activeUsers, totalCourses, totalBooks, activeCourses] =
    await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: { isActive: true } }),
      prisma.availableCourses.count(),
      prisma.books.count(),
      prisma.availableCourses.count({ where: { isActive: true } }),
    ]);

  return (
    <div className="space-y-8">
      <div className="rounded-[2rem] border border-border/70 bg-slate-950 px-8 py-10 text-white shadow-xl shadow-slate-950/10">
        <p className="text-xs uppercase tracking-[0.3em] text-brand/70">
          نظرة عامة
        </p>
        <h2 className="mt-3 text-3xl font-black">لوحة التحكم الرئيسية</h2>
        <p className="mt-3 max-w-2xl text-sm text-slate-300">
          هذه الصفحة تعرض ملخصًا سريعًا لأهم بيانات المنصة. يمكنك الانتقال إلى إدارة الطلاب أو إدارة الكتب من الشريط الجانبي.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-3xl border border-border/70 bg-white p-6 shadow-sm">
          <p className="text-sm font-semibold text-muted-foreground">عدد الطلاب</p>
          <p className="mt-5 text-4xl font-black text-foreground">{totalUsers}</p>
          <p className="mt-3 text-sm text-muted-foreground">الطلاب المسجلين في النظام</p>
        </div>
        <div className="rounded-3xl border border-border/70 bg-white p-6 shadow-sm">
          <p className="text-sm font-semibold text-muted-foreground">الطلاب النشطين</p>
          <p className="mt-5 text-4xl font-black text-foreground">{activeUsers}</p>
          <p className="mt-3 text-sm text-muted-foreground">الطلاب المفعلين الآن</p>
        </div>
        <div className="rounded-3xl border border-border/70 bg-white p-6 shadow-sm">
          <p className="text-sm font-semibold text-muted-foreground">عدد الدورات</p>
          <p className="mt-5 text-4xl font-black text-foreground">{totalCourses}</p>
          <p className="mt-3 text-sm text-muted-foreground">الدورات المسجلة في المنصة</p>
        </div>
        <div className="rounded-3xl border border-border/70 bg-white p-6 shadow-sm">
          <p className="text-sm font-semibold text-muted-foreground">عدد الكتب</p>
          <p className="mt-5 text-4xl font-black text-foreground">{totalBooks}</p>
          <p className="mt-3 text-sm text-muted-foreground">الكتب المتاحة عبر جميع الدورات</p>
        </div>
      </div>

      <div className="rounded-3xl border border-border/70 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-xl font-black text-foreground">مرحبا {user.firstName || user.phone}</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              اختر مهمة من الشريط الجانبي لإدارة الطلاب أو إدارة الكتب.
            </p>
          </div>
          <div className="rounded-3xl bg-brand/10 px-4 py-3 text-sm font-semibold text-brand">
            حالة الحساب: {user.isAdmin ? "مدير" : "مستخدم"}
          </div>
        </div>
      </div>
    </div>
  );
}
