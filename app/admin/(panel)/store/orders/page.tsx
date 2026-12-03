import Link from "next/link";
import { notFound } from "next/navigation";

import { PageHeader } from "@/components/admin/PageHeader";
import { requireAdminUser } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { getAdminMetadata } from "@/lib/seo";

export async function generateMetadata() { return getAdminMetadata("storeManagement"); }

function money(value: number) { return `${(value / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ر.س`; }

export default async function StoreOrdersPage() {
  const { user } = await requireAdminUser({ permission: "COURSES_VIEW" });
  if (!user.isAdmin) notFound();
  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000);
  const monthAgo = new Date(now.getTime() - 30 * 86_400_000);
  const [orders, weekPaid, monthPaid, weekCount, monthCount] = await Promise.all([
    prisma.storeOrder.findMany({ orderBy: { createdAt: "desc" }, take: 300, include: { user: { select: { firstName: true, lastName: true, phone: true } } } }),
    prisma.storeOrder.aggregate({ where: { status: "PAID", paidAt: { gte: weekAgo } }, _sum: { totalHalalas: true }, _count: { id: true } }),
    prisma.storeOrder.aggregate({ where: { status: "PAID", paidAt: { gte: monthAgo } }, _sum: { totalHalalas: true }, _count: { id: true } }),
    prisma.storeOrder.count({ where: { createdAt: { gte: weekAgo } } }),
    prisma.storeOrder.count({ where: { createdAt: { gte: monthAgo } } }),
  ]);
  return <div className="space-y-6"><PageHeader title="سجل الطلبات والفواتير"/><Link href="/admin/store" className="text-sm font-bold text-brand hover:underline">العودة إلى إدارة المتجر</Link><section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[["إيراد آخر 7 أيام", money(weekPaid._sum.totalHalalas ?? 0)], ["المدفوعات خلال 7 أيام", weekPaid._count.id], ["إيراد آخر 30 يومًا", money(monthPaid._sum.totalHalalas ?? 0)], ["الطلبات خلال 30 يومًا", monthCount]].map(([label, value]) => <article key={label} className="rounded-2xl border border-border bg-card p-5"><p className="text-xs font-bold text-muted-foreground">{label}</p><p className="mt-2 text-xl font-black">{value}</p></article>)}</section><p className="text-xs text-muted-foreground">عدد الطلبات في آخر 7 أيام: {weekCount} · المدفوعات المسجلة فقط تدخل في الإيرادات. حتى الآن لا يوجد موفر دفع مرتبط بالمنصة.</p><div className="overflow-x-auto rounded-2xl border border-border bg-card"><table className="w-full min-w-[850px] text-start text-sm"><thead className="bg-muted/30 text-xs"><tr><th className="p-3">رقم الفاتورة</th><th className="p-3">الطالب</th><th className="p-3">المنتج</th><th className="p-3">الإجمالي</th><th className="p-3">الحالة</th><th className="p-3">التاريخ</th><th className="p-3">الفاتورة</th></tr></thead><tbody className="divide-y divide-border">{orders.map((order) => <tr key={order.id}><td dir="ltr" className="p-3 font-bold">{order.invoiceNumber}</td><td className="p-3">{[order.user.firstName, order.user.lastName].filter(Boolean).join(" ") || order.user.phone}<span dir="ltr" className="mt-1 block text-xs text-muted-foreground">{order.user.phone}</span></td><td className="p-3">{order.productTitle} · {order.courseShortCode}</td><td className="p-3 font-bold">{order.totalHalalas === 0 ? "مجاني" : money(order.totalHalalas)}</td><td className="p-3">{order.status}</td><td className="p-3">{order.createdAt.toLocaleDateString("ar-SA")}</td><td className="p-3"><Link className="font-bold text-brand underline" href={`/orders/${encodeURIComponent(order.invoiceNumber)}/invoice`}>عرض</Link></td></tr>)}</tbody></table>{!orders.length && <p className="p-10 text-center text-sm text-muted-foreground">لا توجد طلبات مسجلة.</p>}</div></div>;
}
