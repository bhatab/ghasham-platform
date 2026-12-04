import Link from "next/link";
import { BadgePercent, Plus } from "lucide-react";
import { deleteStoreCoupon, saveStoreCoupon } from "@/actions/admin/store";
import { AdminModal } from "@/components/admin/AdminModal";
import { PageHeader } from "@/components/admin/PageHeader";
import { PermissionGuard } from "@/components/admin/PermissionGuard";
import { Button } from "@/components/ui/button";
import { requireAdminUser } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { getAdminMetadata } from "@/lib/seo";
export async function generateMetadata() { return getAdminMetadata("storeManagement"); }
const field = "min-h-11 rounded-xl border border-border bg-background px-3 text-sm";
const label = "grid gap-2 text-xs font-bold text-muted-foreground";
export default async function AdminStoreCouponsPage() {
 const { user, permissions } = await requireAdminUser({ permission: "COURSES_VIEW" }); const editable=user.isAdmin||permissions.can("COURSES_EDIT");
 const [courses,coupons,students]=await Promise.all([
  prisma.availableCourses.findMany({where:user.isAdmin?undefined:{activatedCourses:{some:{userId:user.id,isActive:true}}},orderBy:{shortCode:"desc"},take:100,select:{storeProduct:{select:{id:true,titleAr:true}}}}),
  editable?prisma.storeCoupon.findMany({orderBy:{createdAt:"desc"},take:100,include:{product:{select:{titleAr:true}},boundUser:{select:{phone:true}},_count:{select:{redemptions:true}}}}):Promise.resolve([]),
  editable?prisma.user.findMany({where:{isAdmin:false,permissions:"0",isActive:true},orderBy:{firstName:"asc"},take:1000,select:{id:true,firstName:true,lastName:true,phone:true}}):Promise.resolve([])
 ]);
 return <div className="space-y-6"><PageHeader title="أكواد الخصم" description="أنشئ أكواداً عامة أو مرتبطة بمنتج أو طالب محدد."/><Link href="/admin/store" className="text-sm font-bold text-brand hover:underline">العودة إلى إدارة المتجر</Link>
 {editable&&<AdminModal title="إنشاء كود خصم" size="lg" trigger={<Button color="brand"><Plus className="size-4"/>كود خصم جديد</Button>}><form action={saveStoreCoupon} className="grid gap-4 sm:grid-cols-2">
 <label className={label}>رمز الخصم<input name="code" required minLength={3} maxLength={64} dir="ltr" className={field}/></label><label className={label}>نوع الخصم<select name="kind" className={field}><option value="PERCENT">نسبة مئوية</option><option value="FIXED_HALALAS">مبلغ بالهللات</option></select></label><label className={label}>قيمة الخصم<input name="value" type="number" min="1" step="1" required dir="ltr" className={field}/></label><label className={label}>المنتج<select name="productId" className={field}><option value="">جميع المنتجات</option>{courses.flatMap(c=>c.storeProduct?[c.storeProduct]:[]).map(p=><option key={p.id} value={p.id}>{p.titleAr}</option>)}</select></label><label className={`${label} sm:col-span-2`}>طالب محدد (اختياري)<select name="boundUserId" className={field}><option value="">كل الطلاب المؤهلين</option>{students.map(s=><option key={s.id} value={s.id}>{[s.firstName,s.lastName].filter(Boolean).join(" ")||s.phone} · {s.phone}</option>)}</select></label><label className={label}>حد الاستخدام<input name="maxUses" type="number" min="1" max="1000000" dir="ltr" className={field}/></label><label className="flex items-center gap-2 self-end text-sm font-bold"><input type="checkbox" name="isActive" defaultChecked className="size-4 accent-brand"/>مفعّل</label><Button type="submit" color="brand" className="sm:col-span-2">حفظ الكود</Button></form></AdminModal>}
 <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{coupons.map(c=><article key={c.id} className="rounded-2xl border border-border bg-card p-5 shadow-sm"><div className="flex items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand"><BadgePercent className="size-5"/></span><div className="min-w-0 flex-1"><h2 className="font-mono text-lg font-black" dir="ltr">{c.code}</h2><p className="mt-1 text-sm text-muted-foreground">{c.kind==="PERCENT"?`${c.value}%`:`${(c.value/100).toFixed(2)} ر.س`} · {c.product?.titleAr??"كل المنتجات"}</p></div><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${c.isActive?"bg-success/10 text-success":"bg-muted text-muted-foreground"}`}>{c.isActive?"مفعّل":"متوقف"}</span></div><p className="mt-4 text-sm text-muted-foreground">الاستخدامات: {c._count.redemptions}/{c.maxUses??"بلا حد"} · الطالب: {c.boundUser?.phone??"غير مقيّد"}</p>{editable&&<PermissionGuard permission="COURSES_EDIT"><form action={deleteStoreCoupon} className="mt-4"><input type="hidden" name="id" value={c.id}/><Button type="submit" variant="outline" color="destructive" size="sm">حذف الكود</Button></form></PermissionGuard>}</article>)}{coupons.length===0&&<p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">لا توجد أكواد خصم.</p>}</section></div>;
}
