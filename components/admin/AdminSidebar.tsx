import Link from "next/link";
import { ShieldCheck, Users, BookOpen, ArrowLeftRight } from "lucide-react";

import type { CurrentUser } from "@/lib/auth";
import type { PermissionSet } from "@/lib/permissions";

type CourseOption = {
  id: string;
  shortCode: string;
  isActive: boolean;
};

type AdminSidebarProps = {
  courses: CourseOption[];
  currentUser: CurrentUser;
  permissions: PermissionSet;
};

export default function AdminSidebar({
  courses,
  currentUser,
  permissions,
}: AdminSidebarProps) {
  return (
    <aside className="rounded-[2rem] border border-border/70 bg-white p-6 shadow-sm">
      <div className="mb-8 space-y-3">
        <div className="flex items-center gap-3 rounded-3xl bg-brand/10 p-4 text-brand">
          <ShieldCheck className="h-5 w-5" />
          <div>
            <p className="text-xs uppercase tracking-[0.25em] text-brand/80">
              لوحة الأدمن
            </p>
            <p className="font-semibold">
              {currentUser.firstName || currentUser.phone}
            </p>
          </div>
        </div>

        <div className="space-y-1 text-sm font-semibold text-foreground">
          <Link
            href="/admin"
            className="flex items-center gap-3 rounded-2xl px-4 py-3 transition-colors hover:bg-muted"
          >
            <ArrowLeftRight className="h-4 w-4" />
            لوحة التحكم
          </Link>
          <Link
            href="/admin/students"
            className="flex items-center gap-3 rounded-2xl px-4 py-3 transition-colors hover:bg-muted"
          >
            <Users className="h-4 w-4" />
            إدارة الطلاب
          </Link>
          <Link
            href="/admin/books"
            className="flex items-center gap-3 rounded-2xl px-4 py-3 transition-colors hover:bg-muted"
          >
            <BookOpen className="h-4 w-4" />
            إدارة الكتب
          </Link>
        </div>
      </div>

      <div className="space-y-4">
        <div className="text-xs uppercase tracking-[0.25em] text-muted-foreground">
          الدورات
        </div>
        <div className="grid gap-2">
          {courses.map((course) => (
            <Link
              href={`/admin/books/${course.id}`}
              key={course.id}
              className="flex items-center justify-between rounded-2xl border border-border/70 bg-muted/60 px-4 py-3 text-sm transition-colors hover:border-brand hover:bg-white"
            >
              <span>{course.shortCode}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  course.isActive
                    ? "bg-success/10 text-success"
                    : "bg-destructive/10 text-destructive"
                }`}
              >
                {course.isActive ? "نشطة" : "متوقفة"}
              </span>
            </Link>
          ))}
        </div>
      </div>
    </aside>
  );
}
