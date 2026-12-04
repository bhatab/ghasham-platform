import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Prisma } from "@/app/generated/prisma/client";
import { AdminListFilters } from "@/components/admin/AdminListFilters";
import { AdminPagination } from "@/components/admin/AdminPagination";
import { PageHeader } from "@/components/admin/PageHeader";
import { requireAdminUser } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { getAdminMetadata } from "@/lib/seo";

export async function generateMetadata() { return getAdminMetadata("storeManagement"); }
const statuses = ["PENDING_PAYMENT", "PAID", "FREE", "FAILED", "CANCELLED", "REFUNDED"] as const;
type Params = { q?: string; status?: string; sort?: string; page?: string };
export default async function StoreOrdersPage({ searchParams }: { searchParams: Promise<Params> }) {
  await requireAdminUser({ isRootAdmin: true });
  const [{q="",status="all",sort="newest",page:pageText="1"},t,locale] = await Promise.all([searchParams,getTranslations("AdminStoreOrders"),getLocale()]);
  const page = Math.max(1,Number.parseInt(pageText,10)||1);
  const pageSize = 25;
  const normalized = q.trim().slice(0,100);
  const where: Prisma.StoreOrderWhereInput = {
    ...(statuses.includes(status as typeof statuses[number]) ? {status:status as typeof statuses[number]} : {}),
    ...(normalized ? {OR:[{invoiceNumber:{contains:normalized}},{productTitle:{contains:normalized}},{courseShortCode:{contains:normalized}},{user:{OR:[{phone:{contains:normalized}},{firstName:{contains:normalized}},{lastName:{contains:normalized}}]}}]} : {}),
  };
  const orderBy: Prisma.StoreOrderOrderByWithRelationInput = sort === "oldest" ? {createdAt:"asc"} : sort === "student" ? {user:{firstName:"asc"}} : sort === "product" ? {productTitle:"asc"} : sort === "status" ? {status:"asc"} : {createdAt:"desc"};
  const now = new Date();
  const weekAgo = new Date(now.getTime()-7*86_400_000);
  const monthAgo = new Date(now.getTime()-30*86_400_000);
  const [orders,count,weekPaid,monthPaid,weekCount,monthCount] = await Promise.all([
    prisma.storeOrder.findMany({where,orderBy,skip:(page-1)*pageSize,take:pageSize,include:{user:{select:{firstName:true,lastName:true,phone:true}}}}),
    prisma.storeOrder.count({where}),
    prisma.storeOrder.aggregate({where:{status:"PAID",paidAt:{gte:weekAgo}},_sum:{totalHalalas:true},_count:{id:true}}),
    prisma.storeOrder.aggregate({where:{status:"PAID",paidAt:{gte:monthAgo}},_sum:{totalHalalas:true}}),
    prisma.storeOrder.count({where:{createdAt:{gte:weekAgo}}}),
    prisma.storeOrder.count({where:{createdAt:{gte:monthAgo}}}),
  ]);
  const money = (value:number) => new Intl.NumberFormat(locale === "ar" ? "ar-SA" : "en-US",{style:"currency",currency:"SAR"}).format(value/100);
  const date = (value:Date) => new Intl.DateTimeFormat(locale === "ar" ? "ar-SA-u-ca-gregory" : "en-US",{dateStyle:"medium",timeZone:"Asia/Riyadh"}).format(value);
  const columns = ["invoice","student","product","total","status","date","actions"] as const;
  return <div className="space-y-6"><PageHeader title={t("title")} description={t("description")}/><section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[[t("revenueWeek"),money(weekPaid._sum.totalHalalas??0)],[t("paidWeek"),weekPaid._count.id],[t("revenueMonth"),money(monthPaid._sum.totalHalalas??0)],[t("ordersMonth"),monthCount]].map(([label,value])=><article key={label} className="rounded-2xl border border-border bg-card p-5"><p className="text-xs font-bold text-muted-foreground">{label}</p><p className="mt-2 text-xl font-black">{value}</p></article>)}</section><p className="text-xs text-muted-foreground">{t("summary",{week:weekCount,results:count})}</p><AdminListFilters query={q} placeholder={t("search")} filters={[{name:"status",label:t("status"),value:status,options:[{value:"all",label:t("all")},...statuses.map((value)=>({value,label:t(value)}))]},{name:"sort",label:t("sort"),value:sort,options:[{value:"newest",label:t("newest")},{value:"oldest",label:t("oldest")},{value:"student",label:t("student")},{value:"product",label:t("product")},{value:"status",label:t("status")}]}]}/><section className="admin-data-table"><div className="admin-data-table-header hidden grid-cols-[1.1fr_1.2fr_1.5fr_1fr_1fr_1fr_auto] gap-3 px-5 py-3 md:grid">{columns.map((key)=><span key={key}>{t(key)}</span>)}</div><div className="admin-data-table-body divide-y divide-border">{orders.map((order)=><article key={order.id} className="admin-data-table-row grid grid-cols-[1.1fr_1.2fr_1.5fr_1fr_1fr_1fr_auto] gap-3 px-5 py-4 md:items-center"><p data-label={t("invoice")} dir="ltr" className="font-bold">{order.invoiceNumber}</p><div data-label={t("student")} className="text-sm">{[order.user.firstName,order.user.lastName].filter(Boolean).join(" ")||order.user.phone}<p dir="ltr" className="text-xs text-muted-foreground">{order.user.phone}</p></div><p data-label={t("product")} className="text-sm">{order.productTitle} · {order.courseShortCode}</p><p data-label={t("total")} className="font-bold">{order.totalHalalas===0?t("free"):money(order.totalHalalas)}</p><p data-label={t("status")} className="text-sm">{t(order.status)}</p><p data-label={t("date")} className="text-sm">{date(order.createdAt)}</p><div data-label={t("actions")}>{["PAID","FREE"].includes(order.status)?<Link href={`/orders/${encodeURIComponent(order.invoiceNumber)}/invoice`} className="text-sm font-bold text-brand underline">{t("viewInvoice")}</Link>:"—"}</div></article>)}{!orders.length&&<p className="p-10 text-center text-sm text-muted-foreground">{t("empty")}</p>}</div></section><AdminPagination page={page} totalPages={Math.max(1,Math.ceil(count/pageSize))} previousLabel={t("previous")} nextLabel={t("next")} ariaLabel={t("pagination")} baseQuery={new URLSearchParams({...(q?{q}:{}),...(status!=="all"?{status}:{}),...(sort!=="newest"?{sort}:{})})}/></div>;
}
