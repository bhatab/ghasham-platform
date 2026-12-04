import Link from "next/link";
import { BadgePercent, Boxes, ReceiptText } from "lucide-react";
import { PageHeader } from "@/components/admin/PageHeader";
import { requireAdminUser } from "@/lib/admin";
import { getAdminMetadata } from "@/lib/seo";

export async function generateMetadata() { return getAdminMetadata("storeManagement"); }

const sections = [
  { href: "/admin/store/coupons", title: "إدارة أكواد الخصم", description: "إنشاء الأكواد وتحديد المنتجات والطلاب وعدد مرات الاستخدام.", Icon: BadgePercent },
  { href: "/admin/store/products", title: "إدارة منتجات المتجر", description: "إعداد المنتجات والأسعار والأغلفة وعينات الكتب قبل النشر.", Icon: Boxes },
  { href: "/admin/store/orders", title: "سجل الطلبات والفواتير", description: "متابعة الطلبات والمدفوعات وتنزيل الفواتير.", Icon: ReceiptText },
];

export default async function AdminStorePage() {
  await requireAdminUser({ permission: "COURSES_VIEW" });
  return <div className="space-y-6"><PageHeader title="إدارة المتجر" description="اختر القسم الذي تريد إدارته."/><div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{sections.map(({href,title,description,Icon})=><Link key={href} href={href} className="group rounded-2xl border border-border bg-card p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-brand/40 hover:shadow-md"><span className="grid size-12 place-items-center rounded-xl bg-brand/10 text-brand"><Icon className="size-5"/></span><h2 className="mt-4 font-black group-hover:text-brand">{title}</h2><p className="mt-2 text-sm leading-6 text-muted-foreground">{description}</p><span className="mt-4 inline-flex text-sm font-bold text-brand">فتح القسم ←</span></Link>)}</div></div>;
}
