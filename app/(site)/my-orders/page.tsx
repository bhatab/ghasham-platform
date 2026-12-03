import Link from "next/link";
import { redirect } from "next/navigation";

import { getCurrentUser } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { getLocale } from "next-intl/server";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "طلباتي", robots: { index: false, follow: false } };

export default async function MyOrdersPage() {
  const [user, locale] = await Promise.all([getCurrentUser(), getLocale()]);
  if (!user) redirect("/login?next=%2Fmy-orders");
  const english = locale !== "ar";
  const orders = await prisma.storeOrder.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 100, select: { invoiceNumber: true, productTitle: true, courseShortCode: true, totalHalalas: true, status: true, createdAt: true } });
  return <main className="mx-auto min-h-[65vh] max-w-4xl px-5 py-10"><h1 className="text-2xl font-black">{english ? "My orders" : "طلباتي"}</h1><p className="mt-2 text-sm text-muted-foreground">{english ? "Your orders and invoices." : "سجل طلباتك وفواتيرك."}</p><div className="mt-6 divide-y divide-border rounded-2xl border border-border bg-card px-4">{orders.map((order) => <div key={order.invoiceNumber} className="flex flex-wrap items-center justify-between gap-4 py-4"><div><p className="font-black">{order.productTitle}</p><p dir="ltr" className="mt-1 text-xs text-muted-foreground">{order.invoiceNumber} · {order.createdAt.toLocaleDateString(english ? "en" : "ar-SA")}</p></div><div className="flex items-center gap-4"><span className="text-sm font-black">{order.totalHalalas === 0 ? (english ? "Free" : "مجاني") : `${(order.totalHalalas / 100).toFixed(2)} ﷼`}</span><Link href={`/orders/${encodeURIComponent(order.invoiceNumber)}/invoice`} className="rounded-xl border border-border px-3 py-2 text-xs font-bold text-brand">{english ? "Invoice" : "الفاتورة"}</Link></div></div>)}{!orders.length && <p className="py-10 text-center text-sm text-muted-foreground">{english ? "No orders yet." : "لا توجد طلبات حتى الآن."}</p>}</div></main>;
}
