import Image from "next/image";

import { deleteStoreCoupon, deleteStoreProductMedia, saveStoreCoupon, saveStoreProduct, saveStoreProductMedia } from "@/actions/admin/store";
import { PageHeader } from "@/components/admin/PageHeader";
import { PermissionGuard } from "@/components/admin/PermissionGuard";
import { Button } from "@/components/ui/button";
import { requireAdminUser } from "@/lib/admin";
import { getCourseDisplayName } from "@/lib/course-code";
import prisma from "@/lib/prisma";
import { getAdminMetadata } from "@/lib/seo";
import { getTranslations } from "next-intl/server";

export async function generateMetadata() { return getAdminMetadata("storeManagement"); }

const fieldClass = "min-h-11 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none focus:border-brand";
const labelClass = "grid gap-2 text-xs font-bold text-muted-foreground";

export default async function AdminStorePage() {
  const { user, permissions } = await requireAdminUser({ permission: "COURSES_VIEW" });
  const [t, courseT, courses, coupons] = await Promise.all([
    getTranslations("Admin"),
    getTranslations("MyContent"),
    prisma.availableCourses.findMany({
      where: user.isAdmin ? undefined : { activatedCourses: { some: { userId: user.id, isActive: true } } },
      orderBy: { shortCode: "desc" },
      take: 100,
      select: {
        id: true,
        shortCode: true,
        storeProduct: { select: {
          id: true, titleAr: true, titleEn: true, subtitleAr: true, subtitleEn: true,
          descriptionAr: true, descriptionEn: true, bookCount: true, priceHalalas: true,
          compareAtHalalas: true, isPublished: true, coverMimeType: true, updatedAt: true,
          features: { orderBy: { sortOrder: "asc" }, select: { labelAr: true, labelEn: true } },
          media: { orderBy: [{ kind: "asc" }, { sortOrder: "asc" }], select: { id: true, kind: true, titleAr: true } },
        } },
      },
    }),
    user.isAdmin || permissions.can("COURSES_EDIT") ? prisma.storeCoupon.findMany({ orderBy: { createdAt: "desc" }, take: 100, include: { product: { select: { titleAr: true } } } }) : Promise.resolve([]),
  ]);
  const canEdit = user.isAdmin || permissions.can("COURSES_EDIT");

  return <div className="space-y-6">
    <PageHeader title={t("storeManagement")} />
    <p className="-mt-4 text-sm text-muted-foreground">تحكم بمنتجات المتجر الداخلي وأسعارها وصورها ومحتواها قبل نشرها.</p>
    {!courses.length && <p className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">لا توجد دورات لإعدادها كمنتجات متجر.</p>}
    {courses.map((course) => {
      const product = course.storeProduct;
      return <section key={course.id} className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-lg font-black">{getCourseDisplayName(course.shortCode, (key) => courseT(key))}</h2><p className="mt-1 text-xs text-muted-foreground">{product?.isPublished ? "منشور في /store" : "مسودة غير ظاهرة للطلاب"}</p></div>
          {product?.coverMimeType && <Image src={`/api/store/products/${product.id}/image?v=${product.updatedAt.getTime()}`} alt="صورة المنتج" width={76} height={76} unoptimized className="size-16 rounded-xl border border-border object-cover" />}
        </div>
        <PermissionGuard permission="COURSES_EDIT"><form action={saveStoreProduct} className="grid gap-4 rounded-xl border border-border bg-muted/10 p-4 sm:grid-cols-2">
          <input type="hidden" name="courseId" value={course.id} />
          <label className={labelClass}>اسم المنتج بالعربية<input name="titleAr" required maxLength={180} defaultValue={product?.titleAr ?? ""} className={fieldClass} /></label>
          <label className={labelClass}>Product name (English)<input name="titleEn" required maxLength={180} defaultValue={product?.titleEn ?? ""} dir="ltr" className={fieldClass} /></label>
          <label className={labelClass}>عبارة قصيرة بالعربية<input name="subtitleAr" maxLength={240} defaultValue={product?.subtitleAr ?? ""} className={fieldClass} /></label>
          <label className={labelClass}>Short description (English)<input name="subtitleEn" maxLength={240} defaultValue={product?.subtitleEn ?? ""} dir="ltr" className={fieldClass} /></label>
          <label className={labelClass}>الوصف بالعربية<textarea name="descriptionAr" rows={3} maxLength={10_000} defaultValue={product?.descriptionAr ?? ""} className={fieldClass} /></label>
          <label className={labelClass}>Description (English)<textarea name="descriptionEn" rows={3} maxLength={10_000} defaultValue={product?.descriptionEn ?? ""} dir="ltr" className={fieldClass} /></label>
          <label className={labelClass}>السعر بالريال<input name="price" type="number" min="0.01" step="0.01" inputMode="decimal" required defaultValue={product ? (product.priceHalalas / 100).toFixed(2) : ""} dir="ltr" className={fieldClass} /></label>
          <label className={labelClass}>السعر قبل الخصم (اختياري)<input name="compareAtPrice" type="number" min="0.01" step="0.01" inputMode="decimal" defaultValue={product?.compareAtHalalas ? (product.compareAtHalalas / 100).toFixed(2) : ""} dir="ltr" className={fieldClass} /></label>
          <label className={labelClass}>عدد الكتب المعروض<input name="bookCount" type="number" min="0" max="999" step="1" required defaultValue={product?.bookCount ?? 0} dir="ltr" className={fieldClass} /></label>
          <label className={labelClass}>صورة مربعة للمنتج<input name="cover" type="file" accept="image/png,image/jpeg,image/webp" className="text-xs file:me-3 file:rounded-lg file:border-0 file:bg-brand/10 file:px-3 file:py-2 file:font-bold file:text-brand" /><span>PNG أو JPEG أو WebP، حتى 2 MB.</span></label>
          <label className="flex items-center gap-2 text-sm font-bold"><input name="isPublished" type="checkbox" defaultChecked={product?.isPublished ?? false} className="size-4 accent-brand" />نشر المنتج في المتجر</label>
          <div className="sm:col-span-2 grid gap-3 sm:grid-cols-2"><label className={labelClass}>مميزات المنتج بالعربية، ميزة في كل سطر<textarea name="featuresAr" rows={4} defaultValue={product?.features.map((feature) => feature.labelAr).join("\n") ?? ""} className={fieldClass} /></label><label className={labelClass}>Features in English, one per line<textarea name="featuresEn" rows={4} dir="ltr" defaultValue={product?.features.map((feature) => feature.labelEn).join("\n") ?? ""} className={fieldClass} /></label></div>
          <Button type="submit" color="brand" className="w-fit sm:col-span-2" disabled={!canEdit}>حفظ بيانات المنتج</Button>
        </form></PermissionGuard>

        {product && <PermissionGuard permission="COURSES_EDIT"><div className="grid gap-4 lg:grid-cols-2">
          {(["TESTIMONIAL", "STUDENT_SCORE"] as const).map((kind) => <div key={kind} className="rounded-xl border border-border p-4">
            <h3 className="font-black">{kind === "TESTIMONIAL" ? "آراء الطلاب (صور)" : "درجات الطلاب (صور)"}</h3>
            <form action={saveStoreProductMedia} className="mt-3 grid gap-3">
              <input type="hidden" name="productId" value={product.id} /><input type="hidden" name="kind" value={kind} />
              <label className={labelClass}>عنوان أو وصف<input name="titleAr" maxLength={180} className={fieldClass} /></label>
              <label className={labelClass}>Caption (English)<input name="titleEn" maxLength={180} dir="ltr" className={fieldClass} /></label>
              <label className={labelClass}>ترتيب العرض<input name="sortOrder" type="number" min="0" max="10000" defaultValue="0" dir="ltr" className={fieldClass} /></label>
              <label className={labelClass}>Image / صورة<input name="image" type="file" accept="image/png,image/jpeg,image/webp" required className="text-xs file:me-3 file:rounded-lg file:border-0 file:bg-brand/10 file:px-3 file:py-2 file:font-bold file:text-brand" /></label>
              <Button type="submit" variant="outline" className="w-fit">إضافة صورة</Button>
            </form>
            <div className="mt-4 flex flex-wrap gap-2">{product.media.filter((item) => item.kind === kind).map((item) => <form key={item.id} action={deleteStoreProductMedia} className="relative">
              <input type="hidden" name="id" value={item.id} /><input type="hidden" name="productId" value={product.id} />
              <Image src={`/api/store/media/${item.id}`} alt={item.titleAr ?? "صورة من المتجر"} width={72} height={72} unoptimized className="size-[72px] rounded-lg border border-border object-cover" />
              <button type="submit" className="absolute -end-1 -top-1 grid size-6 place-items-center rounded-full bg-destructive text-xs font-black text-white" aria-label="حذف الصورة">×</button>
            </form>)}</div>
          </div>)}
        </div></PermissionGuard>}
      </section>;
    })}

    <PermissionGuard permission="COURSES_EDIT"><section className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">
      <h2 className="text-lg font-black">أكواد الخصم</h2><p className="mt-1 text-sm text-muted-foreground">تُحسب قيمة الخصم على الخادم من سعر المنتج المسجل في قاعدة البيانات.</p>
      <form action={saveStoreCoupon} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <label className={labelClass}>رمز الخصم<input name="code" required minLength={3} maxLength={64} dir="ltr" className={fieldClass} /></label>
        <label className={labelClass}>النوع<select name="kind" className={fieldClass}><option value="PERCENT">نسبة مئوية</option><option value="FIXED_HALALAS">مبلغ بالهللات</option></select></label>
        <label className={labelClass}>قيمة الخصم<input name="value" type="number" min="1" step="1" required dir="ltr" className={fieldClass} /></label>
        <label className={labelClass}>ينطبق على<select name="productId" className={fieldClass}><option value="">جميع المنتجات</option>{courses.filter((course) => course.storeProduct).map((course) => <option key={course.storeProduct!.id} value={course.storeProduct!.id}>{course.storeProduct!.titleAr}</option>)}</select></label>
        <label className="flex items-center gap-2 text-sm font-bold"><input type="checkbox" name="isActive" defaultChecked className="size-4 accent-brand" />مفعّل</label>
        <Button type="submit" color="brand" className="w-fit">حفظ الرمز</Button>
      </form>
      <div className="mt-5 divide-y divide-border">{coupons.map((coupon) => <div key={coupon.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><p className="text-sm font-bold" dir="ltr">{coupon.code} <span className="text-muted-foreground">· {coupon.kind === "PERCENT" ? `${coupon.value}%` : `${(coupon.value / 100).toFixed(2)} ر.س`} · {coupon.product?.titleAr ?? "كل المنتجات"}</span></p><form action={deleteStoreCoupon}><input type="hidden" name="id" value={coupon.id} /><Button type="submit" variant="outline" color="destructive">حذف</Button></form></div>)}</div>
    </section></PermissionGuard>
  </div>;
}
