import { Plus } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { deleteStoreCoupon, saveStoreCoupon } from "@/actions/admin/store";
import { AdminListFilters } from "@/components/admin/AdminListFilters";
import { AdminModal } from "@/components/admin/AdminModal";
import { AdminPagination } from "@/components/admin/AdminPagination";
import { AdminSelectField } from "@/components/admin/AdminSelectField";
import { AdminToggleField } from "@/components/admin/AdminToggleField";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/Input";
import { requireAdminUser } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { getAdminMetadata } from "@/lib/seo";
import { getStoreProductTitle } from "@/lib/store-product-title";

export async function generateMetadata() { return getAdminMetadata("storeManagement"); }
const field = "grid gap-2 text-sm font-bold";
export default async function AdminStoreCouponsPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; sort?: string; page?: string }> }) {
  await requireAdminUser({ isRootAdmin: true });
  const [{q="",status="all",sort="newest",page:pageText="1"},t,locale,products,students] = await Promise.all([
    searchParams, getTranslations("AdminCoupons"), getLocale(),
    prisma.storeProduct.findMany({orderBy:{titleAr:"asc"},select:{id:true,course:{select:{shortCode:true}}}}),
    prisma.user.findMany({where:{isAdmin:false,permissions:"0",isActive:true},orderBy:{firstName:"asc"},take:1000,select:{id:true,firstName:true,lastName:true,phone:true}}),
  ]);
  const page = Math.max(1, Number.parseInt(pageText,10)||1);
  const money = (halalas: number) => new Intl.NumberFormat(locale === "ar" ? "ar-SA" : "en-US", { style: "currency", currency: "SAR" }).format(halalas / 100);
  const listFormat = new Intl.ListFormat(locale === "ar" ? "ar-SA" : "en-US");
  const normalized = q.trim().slice(0,80);
  const where = {...(normalized?{OR:[{code:{contains:normalized}},{boundUser:{phone:{contains:normalized}}}]}:{}),...(status==="active"?{isActive:true}:status==="inactive"?{isActive:false}:{})};
  const [coupons,count]=await Promise.all([
    prisma.storeCoupon.findMany({where,orderBy:sort==="oldest"?{createdAt:"asc"}:{createdAt:"desc"},skip:(page-1)*25,take:25,include:{products:{include:{product:{select:{course:{select:{shortCode:true}}}}}},boundUser:{select:{phone:true}},_count:{select:{redemptions:true}}}}),
    prisma.storeCoupon.count({where}),
  ]);
  return <div className="space-y-6"><PageHeader title={t("title")} description={t("description")} actions={<AdminModal title={t("new")} size="lg" trigger={<Button color="brand"><Plus className="size-4"/>{t("new")}</Button>}><form action={saveStoreCoupon} className="grid gap-4 sm:grid-cols-2"><label className={field}>{t("code")}<Input name="code" required minLength={3} maxLength={64} dir="ltr"/></label><AdminSelectField name="kind" label={t("kind")} defaultValue="PERCENT" options={[{value:"PERCENT",label:t("percent")},{value:"FIXED_HALALAS",label:t("fixed")}]}/><label className={field}>{t("value")}<Input name="value" type="number" min="0.01" step="0.01" required dir="ltr"/></label><label className={field}>{t("maxUses")}<Input name="maxUses" type="number" min="1" max="1000000" dir="ltr"/></label><div className="grid gap-2 sm:col-span-2"><p className="text-sm font-bold">{t("products")}</p><p className="text-xs text-muted-foreground">{t("productsHint")}</p><div className="grid max-h-44 gap-2 overflow-y-auto rounded-xl border border-border p-3 sm:grid-cols-2">{products.map((product)=><label key={product.id} className="flex items-center gap-2 rounded-lg border border-border p-2 text-sm"><input type="checkbox" name="productIds" value={product.id} className="size-4 accent-brand"/>{getStoreProductTitle(product.course.shortCode) ?? t("invalidCode")}</label>)}</div></div><AdminSelectField name="boundUserId" label={t("student")} defaultValue="" options={[{value:"",label:t("allStudents")},...students.map((student)=>({value:student.id,label:`${[student.firstName,student.lastName].filter(Boolean).join(" ")||student.phone} · ${student.phone}`}))]}/><AdminToggleField name="isActive" label={t("active")} defaultChecked/><Button type="submit" color="brand" className="sm:col-span-2">{t("save")}</Button></form></AdminModal>}/>
    <AdminListFilters query={q} placeholder={t("search")} filters={[{name:"status",label:t("status"),value:status,options:[{value:"all",label:t("all")},{value:"active",label:t("active")},{value:"inactive",label:t("inactive")}]},{name:"sort",label:t("sort"),value:sort,options:[{value:"newest",label:t("newest")},{value:"oldest",label:t("oldest")}]}]}/>
    <section className="admin-data-table"><div className="admin-data-table-header hidden grid-cols-[1fr_1fr_2fr_1fr_auto] gap-4 px-5 py-3 md:grid"><span>{t("code")}</span><span>{t("value")}</span><span>{t("audience")}</span><span>{t("uses")}</span><span>{t("actions")}</span></div><div className="admin-data-table-body divide-y divide-border">{coupons.map((coupon)=><article key={coupon.id} className="admin-data-table-row grid grid-cols-[1fr_1fr_2fr_1fr_auto] gap-4 px-5 py-4 md:items-center"><p data-label={t("code")} dir="ltr" className="font-mono font-black">{coupon.code}</p><p data-label={t("value")} className="text-sm">{coupon.kind==="PERCENT"?`${coupon.value}%`:money(coupon.value)}</p><p data-label={t("audience")} className="text-sm">{coupon.products.length?listFormat.format(coupon.products.map((item)=>getStoreProductTitle(item.product.course.shortCode) ?? t("invalidCode"))):t("allProducts")} · {coupon.boundUser?.phone??t("allStudents")}</p><p data-label={t("uses")} className="text-sm">{coupon._count.redemptions}/{coupon.maxUses??"∞"} · {t(coupon.isActive?"active":"inactive")}</p><div data-label={t("actions")}><AdminModal title={t("delete")} size="sm" trigger={<Button variant="outline" color="destructive" size="sm">{t("delete")}</Button>}><form action={deleteStoreCoupon} className="grid gap-4"><input type="hidden" name="id" value={coupon.id}/><p className="text-sm">{t("deleteConfirm")}</p><Button type="submit" color="destructive">{t("delete")}</Button></form></AdminModal></div></article>)}{!coupons.length&&<p className="p-10 text-center text-sm text-muted-foreground">{t("empty")}</p>}</div></section>
    <AdminPagination page={page} totalPages={Math.max(1,Math.ceil(count/25))} previousLabel={t("previous")} nextLabel={t("next")} ariaLabel={t("pagination")} baseQuery={new URLSearchParams({...(q?{q}:{}),...(status!=="all"?{status}:{}),...(sort!=="newest"?{sort}:{})})}/>
  </div>;
}
