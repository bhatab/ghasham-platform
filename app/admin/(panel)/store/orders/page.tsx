import Link from "next/link";
import { Prisma } from "@/app/generated/prisma/client";
import { AdminListFilters } from "@/components/admin/AdminListFilters";
import { PageHeader } from "@/components/admin/PageHeader";
import { requireAdminUser } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { getAdminMetadata } from "@/lib/seo";

export async function generateMetadata() { return getAdminMetadata("storeManagement"); }
function money(value: number) { return `${(value / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ر.س`; }
const statuses = ["PENDING_PAYMENT", "PAID", "FREE", "FAILED", "CANCELLED", "REFUNDED"] as const;
const statusLabel: Record<(typeof statuses)[number], string> = { PENDING_PAYMENT: "بانتظار الدفع", PAID: "مدفوع", FREE: "مجاني", FAILED: "فشل", CANCELLED: "ملغي", REFUNDED: "مسترجع" };

export default async function StoreOrdersPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  const { user } = await requireAdminUser({ permission: "COURSES_VIEW" });
  if (!user.isAdmin) return null;
  const [{ q = "", status = "all" }] = await Promise.all([searchParams]);
  const normalized = q.trim().slice(0, 100);
  const where: Prisma.StoreOrderWhereInput = {
    ...(statuses.includes(status as (typeof statuses)[number]) ? { status: status as (typeof statuses)[number] } : {}),
    ...(normalized ? { OR: [
      { invoiceNumber: { contains: normalized } },
      { productTitle: { contains: normalized } },
      { courseShortCode: { contains: normalized } },
      { user: { OR: [{ phone: { contains: normalized } }, { firstName: { contains: normalized } }, { lastName: { contains: normalized } }] } },
    ] } : {}),
  };
  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000);
  const monthAgo = new Date(now.getTime() - 30 * 86_400_000);
  const [orders, weekPaid, monthPaid, weekCount, monthCount, filteredCount] = await Promise.all([
    prisma.storeOrder.findMany({ where, orderBy: { createdAt: "desc" }, take: 300, include: { user: { select: { firstName: true, lastName: true, phone: true } } } }),
    prisma.storeOrder.aggregate({ where: { status: "PAID", paidAt: { gte: weekAgo } }, _sum: { totalHalalas: true }, _count: { id: true } }),
    prisma.storeOrder.aggregate({ where: { status: "PAID", paidAt: { gte: monthAgo } }, _sum: { totalHalalas: true }, _count: { id: true } }),
    prisma.storeOrder.count({ where: { createdAt: { gte: weekAgo } } }),
    prisma.storeOrder.count({ where: { createdAt: { gte: monthAgo } } }),
    prisma.storeOrder.count({ where }),
  ]);
  return <div className="space-y-6"><PageHeader title="سجل الطلبات والفواتير"/><Link href="/admin/store" className="text-sm font-bold text-brand hover:underline">العودة إلى إدارة المتجر</Link><section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[["إيراد آخر 7 أيام", money(weekPaid._sum.totalHalalas ?? 0)], ["المدفوعات خلال 7 أيام", weekPaid._count.id], ["إيراد آخر 30 يومًا", money(monthPaid._sum.totalHalalas ?? 0)], ["الطلبات خلال 30 يومًا", monthCount]].map(([label, value]) => <article key={label} className="rounded-2xl border border-border bg-card p-5"><p className="text-xs font-bold text-muted-foreground">{label}</p><p className="mt-2 text-xl font-black">{value}</p></article>)}</section><p className="text-xs text-muted-foreground">عدد الطلبات في آخر 7 أيام: {weekCount} · النتائج: {filteredCount} · الإيراد يحتسب الطلبات المدفوعة فقط.</p><AdminListFilters query={q} placeholder="ابحث برقم الفاتورة أو الطالب أو المنتج" filters={[{ name: "status", label: "حالة الطلب", value: status, options: [{ value: "all", label: "كل الحالات" }, ...statuses.map((value) => ({ value, label: statusLabel[value] }))] }]} /><div className="overflow-x-auto rounded-2xl border border-border bg-card"><table className="w-full min-w-[900px] text-start text-sm"><thead className="bg-muted/30 text-xs"><tr><th className="p-3">رقم الفاتورة</th><th className="p-3">الطالب</th><th className="p-3">المنتج</th><th className="p-3">الإجمالي</th><th className="p-3">الحالة</th><th className="p-3">التاريخ</th><th className="p-3">الفاتورة</th></tr></thead><tbody className="divide-y divide-border">{orders.map((order) => <tr key={order.id}><td dir="ltr" className="p-3 font-bold">{order.invoiceNumber}</td><td className="p-3">{[order.user.firstName, order.user.lastName].filter(Boolean).join(" ") || order.user.phone}<span dir="ltr" className="mt-1 block text-xs text-muted-foreground">{order.user.phone}</span></td><td className="p-3">{order.productTitle} · {order.courseShortCode}</td><td className="p-3 font-bold">{order.totalHalalas === 0 ? "مجاني" : money(order.totalHalalas)}</td><td className="p-3">{statusLabel[order.status as (typeof statuses)[number]] ?? order.status}</td><td className="p-3">{order.createdAt.toLocaleDateString("ar-SA")}</td><td className="p-3"><Link className="font-bold text-brand underline" href={`/orders/${encodeURIComponent(order.invoiceNumber)}/invoice`}>عرض الفاتورة</Link></td></tr>)}</tbody></table>{!orders.length && <p className="p-10 text-center text-sm text-muted-foreground">لا توجد طلبات مطابقة.</p>}</div></div>;
}
