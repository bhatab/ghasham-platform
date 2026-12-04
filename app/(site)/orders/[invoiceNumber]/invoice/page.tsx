import { notFound, redirect } from "next/navigation";
import { getLocale } from "next-intl/server";

import { getCurrentUser } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { PrintInvoiceButton } from "@/components/store/PrintInvoiceButton";
import { hasIssuedStoreInvoice } from "@/lib/store-invoice";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "فاتورة الطلب", robots: { index: false, follow: false } };

export default async function InvoicePage({ params }: { params: Promise<{ invoiceNumber: string }> }) {
  const [{ invoiceNumber }, user, locale] = await Promise.all([params, getCurrentUser(), getLocale()]);
  if (!user) redirect(`/login?next=${encodeURIComponent(`/orders/${invoiceNumber}/invoice`)}`);
  const order = await prisma.storeOrder.findUnique({ where: { invoiceNumber }, include: { user: { select: { id: true, firstName: true, lastName: true, phone: true } } } });
  if (!order || (order.userId !== user.id && !user.isAdmin) || !hasIssuedStoreInvoice(order)) notFound();
  const english = locale !== "ar";
  return <main className="mx-auto min-h-[65vh] max-w-3xl px-5 py-10"><article className="rounded-3xl border border-border bg-card p-6 shadow-sm sm:p-10"><header className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-6"><div><p className="text-sm font-black text-brand">{english ? "GHASHAM EDUCATIONAL PLATFORM" : "منصة أ. غشام التعليمية"}</p><h1 className="mt-3 text-2xl font-black">{english ? "Order invoice" : "فاتورة طلب"}</h1></div><PrintInvoiceButton label={english ? "Print / save PDF" : "طباعة / حفظ PDF"} /></header><dl className="mt-6 grid gap-4 sm:grid-cols-2"><div><dt className="text-xs font-bold text-muted-foreground">{english ? "Invoice number" : "رقم الفاتورة"}</dt><dd dir="ltr" className="mt-1 font-black">{order.invoiceNumber}</dd></div><div><dt className="text-xs font-bold text-muted-foreground">{english ? "Date" : "التاريخ"}</dt><dd className="mt-1 font-bold">{order.createdAt.toLocaleString(english ? "en" : "ar-SA")}</dd></div><div><dt className="text-xs font-bold text-muted-foreground">{english ? "Customer" : "الطالب"}</dt><dd className="mt-1 font-bold">{[order.user.firstName, order.user.lastName].filter(Boolean).join(" ") || order.user.phone}</dd></div><div><dt className="text-xs font-bold text-muted-foreground">{english ? "Status" : "الحالة"}</dt><dd className="mt-1 font-bold">{order.status === "FREE" ? (english ? "Free order" : "طلب مجاني") : order.status}</dd></div></dl><div className="mt-8 rounded-2xl border border-border p-4"><div className="flex justify-between gap-4 font-bold"><span>{order.productTitle} · {order.courseShortCode}</span><span>{(order.priceHalalas / 100).toFixed(2)} ﷼</span></div>{order.discountHalalas > 0 && <div className="mt-3 flex justify-between gap-4 text-sm text-success"><span>{english ? "Discount" : "الخصم"} {order.couponCode}</span><span>− {(order.discountHalalas / 100).toFixed(2)} ﷼</span></div>}<div className="mt-4 flex justify-between border-t border-border pt-4 text-lg font-black"><span>{english ? "Total" : "الإجمالي"}</span><span>{order.totalHalalas === 0 ? (english ? "Free" : "مجاني") : `${(order.totalHalalas / 100).toFixed(2)} ﷼`}</span></div></div><p className="mt-6 text-xs leading-6 text-muted-foreground">{english ? "Digital content is available through the platform account after order confirmation." : "المحتوى الرقمي متاح في حساب المنصة بعد تأكيد الطلب."}</p></article></main>;
}
