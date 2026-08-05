import { Metadata } from "next";

import { requireAdminUser } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { toggleStudentActive, updateStudentDetails } from "@/actions/admin";
import { Button } from "@/components/ui/Button";

export const metadata: Metadata = {
  title: "إدارة الطلاب",
};

export default async function AdminStudentsPage() {
  const { permissions } = await requireAdminUser();

  const students = await prisma.user.findMany({
    orderBy: [{ createdAt: "desc" }],
    select: {
      id: true,
      firstName: true,
      lastName: true,
      phone: true,
      isActive: true,
      isAdmin: true,
      createdAt: true,
    },
    take: 50,
  });

  return (
    <div className="space-y-8">
      <div className="rounded-[2rem] border border-border/70 bg-slate-950 px-8 py-10 text-white shadow-xl shadow-slate-950/10">
        <p className="text-xs uppercase tracking-[0.3em] text-brand/70">إدارة الطلاب</p>
        <h2 className="mt-3 text-3xl font-black">لوحة إدارة الطلاب</h2>
        <p className="mt-3 max-w-2xl text-sm text-slate-300">
          صفحتك لإدارة بيانات الطلاب وتشغيل/إيقاف الحسابات. الصلاحية تعتمد على صلاحية العرض والتعديل فقط.
        </p>
      </div>

      <div className="overflow-hidden rounded-[2rem] border border-border/70 bg-white shadow-sm">
        <div className="grid grid-cols-5 gap-4 border-b border-border/70 bg-muted px-6 py-4 text-sm font-semibold text-muted-foreground">
          <span>الاسم</span>
          <span>الهاتف</span>
          <span>الحالة</span>
          <span>مدير</span>
          <span>الإجراءات</span>
        </div>

        <div className="space-y-2 p-4">
          {students.map((student) => (
            <div
              key={student.id}
              className="grid grid-cols-5 gap-4 rounded-3xl border border-border/70 bg-slate-50 p-4"
            >
              <div>
                <p className="font-semibold text-foreground">
                  {student.firstName ?? "-"} {student.lastName ?? ""}
                </p>
              </div>
              <div className="text-sm text-muted-foreground">{student.phone}</div>
              <div>
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${student.isActive ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive"}`}>
                  {student.isActive ? "نشط" : "موقوف"}
                </span>
              </div>
              <div>{student.isAdmin ? "نعم" : "لا"}</div>
              <div className="flex flex-wrap gap-2">
                <form action={toggleStudentActive} className="inline-flex">
                  <input type="hidden" name="userId" value={student.id} />
                  <input type="hidden" name="isActive" value={String(!student.isActive)} />
                  <Button type="submit" variant="outline" color={student.isActive ? "destructive" : "brand"} size="sm">
                    {student.isActive ? "إيقاف" : "تفعيل"}
                  </Button>
                </form>
                <form action={updateStudentDetails} className="inline-flex gap-2">
                  <input type="hidden" name="userId" value={student.id} />
                  <input name="firstName" defaultValue={student.firstName ?? ""} className="hidden" />
                  <input name="lastName" defaultValue={student.lastName ?? ""} className="hidden" />
                  <Button type="submit" variant="outline" color="default" size="sm">
                    تعديل
                  </Button>
                </form>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
