import Link from "next/link";
import { BadgePercent, Boxes, CircleDollarSign, MessageCircle, ReceiptText, Star, TrendingUp } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/PageHeader";
import { requireAdminUser } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { getAdminMetadata } from "@/lib/seo";
export async function generateMetadata() { return getAdminMetadata("storeManagement"); }
const sections=[
 {href:"/admin/store/coupons",key:"coupons",Icon:BadgePercent},
 {href:"/admin/store/products",key:"products",Icon:Boxes},
 {href:"/admin/store/orders",key:"orders",Icon:ReceiptText},
] as const;
export default async function AdminStorePage(){
 const {user}=await requireAdminUser({permission:"COURSES_VIEW"});const [t,storeT,locale]=await Promise.all([getTranslations("Admin"),getTranslations("AdminStoreOverview"),getLocale()]);
 const money=(n:number)=>new Intl.NumberFormat(locale==="ar"?"ar-SA":"en-US",{style:"currency",currency:"SAR",maximumFractionDigits:0}).format(n/100);
 // eslint-disable-next-line react-hooks/purity
 const monthAgo=new Date(Date.now()-30*86_400_000);
 const [products,coupons,paid,orders,pending,reviews,scores]=await Promise.all([
  prisma.storeProduct.count(),prisma.storeCoupon.count({where:{isActive:true}}),
  user.isAdmin?prisma.storeOrder.aggregate({where:{status:"PAID",paidAt:{gte:monthAgo}},_sum:{totalHalalas:true},_count:{id:true}}):Promise.resolve(null),
  user.isAdmin?prisma.storeOrder.count({where:{createdAt:{gte:monthAgo}}}):Promise.resolve(null),
  user.isAdmin?prisma.storeOrder.count({where:{status:"PENDING_PAYMENT"}}):Promise.resolve(null),
  prisma.storeProductMedia.count({where:{kind:"TESTIMONIAL",isVisible:true}}),
  prisma.storeProductMedia.count({where:{kind:"STUDENT_SCORE",isVisible:true}}),
 ]);
 const cards=[{label:storeT("productsCount"),value:products,href:"/admin/store/products",Icon:Boxes},{label:storeT("activeCoupons"),value:coupons,href:"/admin/store/coupons",Icon:BadgePercent},...(user.isAdmin?[{label:storeT("paidRevenue"),value:money(paid?._sum.totalHalalas??0),href:"/admin/store/orders",Icon:CircleDollarSign},{label:storeT("ordersCount"),value:orders??0,href:"/admin/store/orders",Icon:TrendingUp},{label:storeT("pendingOrders"),value:pending??0,href:"/admin/store/orders",Icon:ReceiptText}]:[])];
 return <div className="space-y-6"><PageHeader title={t("storeOverview")} description={storeT("description")}/>
  <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{cards.map(({label,value,href,Icon})=><Link key={label} href={href} className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card p-5 shadow-sm transition hover:border-brand/40 hover:shadow-md"><div><p className="text-sm font-bold text-muted-foreground">{label}</p><p className="mt-3 text-2xl font-black tabular-nums">{value}</p></div><span className="grid size-11 place-items-center rounded-xl bg-brand/10 text-brand"><Icon className="size-5"/></span></Link>)}</section>
  <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{sections.map(({href,key,Icon})=><Link key={href} href={href} className="group rounded-2xl border border-border bg-card p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-brand/40 hover:shadow-md"><span className="grid size-12 place-items-center rounded-xl bg-brand/10 text-brand"><Icon className="size-5"/></span><h2 className="mt-4 font-black group-hover:text-brand">{storeT(`${key}Title`)}</h2><p className="mt-2 min-h-12 text-sm leading-6 text-muted-foreground">{storeT(`${key}Description`)}</p><span className="mt-4 inline-flex text-sm font-bold text-brand">{storeT("openSection")}</span></Link>)}</section>
  <section className="grid gap-3 sm:grid-cols-2"><Link href="/admin/store/reviews" className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4"><MessageCircle className="size-5 text-brand"/><span className="flex-1 font-bold">{storeT("reviewsTitle")}</span><span className="font-black tabular-nums">{reviews}</span><span className="rounded-xl border border-border px-3 py-2 text-xs font-bold">{storeT("open")}</span></Link><Link href="/admin/store/scores" className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4"><Star className="size-5 text-brand"/><span className="flex-1 font-bold">{storeT("scoresTitle")}</span><span className="font-black tabular-nums">{scores}</span><span className="rounded-xl border border-border px-3 py-2 text-xs font-bold">{storeT("open")}</span></Link></section>
 </div>;
}
