import Image from "next/image";
import Link from "next/link";

import { deleteStoreProductMedia, saveStoreProduct, saveStoreProductMedia } from "@/actions/admin/store";
import { PageHeader } from "@/components/admin/PageHeader";
import { AdminModal } from "@/components/admin/AdminModal";
import { PermissionGuard } from "@/components/admin/PermissionGuard";
import { Button } from "@/components/ui/button";
import { StoreSampleCoverDesigner } from "@/components/store/StoreSampleCoverDesigner";
import { StorePricingTiers } from "@/components/admin/StorePricingTiers";
import { StoreFeatureEditor } from "@/components/admin/StoreFeatureEditor";
import { StoreAccessNoticeEditor } from "@/components/admin/StoreAccessNoticeEditor";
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
  const [courseT, courses] = await Promise.all([
    getTranslations("MyContent"),
    prisma.availableCourses.findMany({
      where: user.isAdmin ? undefined : { activatedCourses: { some: { userId: user.id, isActive: true } } },
      orderBy: { shortCode: "desc" },
      take: 100,
      select: {
        id: true,
        shortCode: true,
        books: { where: { isVisible: true, filePath: { not: null } }, orderBy: [{ subject: "asc" }, { sortOrder: "asc" }], select: { id: true, title: true, subject: true } },
        instructors: { where: { isActive: true }, orderBy: [{ subject: "asc" }, { sortOrder: "asc" }], select: { id: true, name: true, subject: true } },
        storeProduct: { select: {
          id: true, titleAr: true, titleEn: true, subtitleAr: true, subtitleEn: true,
          descriptionAr: true, descriptionEn: true, bookCount: true, priceHalalas: true, existingStudentPriceHalalas: true,
          compareAtHalalas: true, isPublished: true, unpublishAt: true, accessEndMode: true, accessEndAt: true, accessCanBeExtended: true, coverMimeType: true, updatedAt: true,
          audiencePrices: { select: { audienceCourseId: true, priceHalalas: true, compareAtHalalas: true } },
          features: { orderBy: { sortOrder: "asc" }, select: { labelAr: true, labelEn: true } },
          media: { orderBy: [{ kind: "asc" }, { sortOrder: "asc" }], select: { id: true, kind: true, titleAr: true } },
          samples: { select: { bookId: true, pageLimit: true, coverMimeType: true } },
        } },
      },
    }),

  ]);
  const canEdit = user.isAdmin || permissions.can("COURSES_EDIT");

  return <div className="space-y-6">
    <PageHeader title="منتجات المتجر" />
    <Link href="/admin/store" className="text-sm font-bold text-brand hover:underline">العودة إلى إدارة المتجر</Link>
    <p className="-mt-4 text-sm text-muted-foreground">تحكم بمنتجات المتجر وأسعارها وصورها ومحتواها قبل نشرها.</p>
    {!courses.length && <p className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">لا توجد دورات لإعدادها كمنتجات متجر.</p>}
    {courses.map((course) => {
      const product = course.storeProduct;
      const booksBySubject = [...new Set(course.books.map((book) => book.subject))].map((subject) => ({ subject, books: course.books.filter((book) => book.subject === subject) }));
      return <section key={course.id} className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-lg font-black">{getCourseDisplayName(course.shortCode, (key) => courseT(key))}</h2><p className="mt-1 text-xs text-muted-foreground">{product?.isPublished ? "منشور في /store" : "مسودة غير ظاهرة للطلاب"}</p></div>
          {product?.coverMimeType && <Image src={`/api/store/products/${product.id}/image?v=${product.updatedAt.getTime()}`} alt="صورة المنتج" width={76} height={76} unoptimized className="size-16 rounded-xl border border-border object-cover" />}
        </div>
        <section className="grid gap-3 rounded-xl border border-border bg-muted/10 p-4 sm:grid-cols-2"><div className="sm:col-span-2"><h3 className="font-black">المعلمون حسب المادة</h3><p className="mt-1 text-xs text-muted-foreground">تُقرأ الأسماء من إسناد المعلمين للدورة، وتُدار من صفحة معلمي الدورة.</p></div>{[...new Set(course.instructors.map((teacher) => teacher.subject))].map((subject) => <div key={subject} className="rounded-xl border border-border bg-card p-3"><p className="text-xs font-black text-brand">{subject}</p><p className="mt-2 text-sm font-bold">{course.instructors.filter((teacher) => teacher.subject === subject).map((teacher) => teacher.name).join("، ")}</p></div>)}{!course.instructors.length && <p className="text-sm text-muted-foreground">لم يُسند معلمون لهذه الدورة بعد.</p>}</section>
        <PermissionGuard permission="COURSES_EDIT"><AdminModal title={`إدارة منتج ${getCourseDisplayName(course.shortCode, (key) => courseT(key))}`} size="xl" trigger={<Button variant="outline">إدارة بيانات المنتج</Button>}><form action={saveStoreProduct} className="grid gap-4 sm:grid-cols-2">
          <input type="hidden" name="courseId" value={course.id} />
          <div className="rounded-xl bg-muted/30 p-3 text-sm sm:col-span-2"><p className="font-bold">اسم المنتج يُنشأ تلقائياً من بيانات الدورة.</p><p className="mt-1 text-muted-foreground">{getCourseDisplayName(course.shortCode, (key) => courseT(key))} · {course.shortCode.toUpperCase()}</p></div>
          <label className={labelClass}>عبارة قصيرة بالعربية<input name="subtitleAr" maxLength={240} defaultValue={product?.subtitleAr ?? ""} className={fieldClass} /></label>
          <label className={labelClass}>Short description (English)<input name="subtitleEn" maxLength={240} defaultValue={product?.subtitleEn ?? ""} dir="ltr" className={fieldClass} /></label>
          <label className={labelClass}>الوصف بالعربية<textarea name="descriptionAr" rows={3} maxLength={10_000} defaultValue={product?.descriptionAr ?? ""} className={fieldClass} /></label>
          <label className={labelClass}>Description (English)<textarea name="descriptionEn" rows={3} maxLength={10_000} defaultValue={product?.descriptionEn ?? ""} dir="ltr" className={fieldClass} /></label>
          <label className={labelClass}>السعر بالريال<input name="price" type="number" min="0" step="0.01" inputMode="decimal" required defaultValue={product ? (product.priceHalalas / 100).toFixed(2) : ""} dir="ltr" className={fieldClass} /></label>
          <label className={labelClass}>السعر قبل الخصم (اختياري)<input name="compareAtPrice" type="number" min="0.01" step="0.01" inputMode="decimal" defaultValue={product?.compareAtHalalas ? (product.compareAtHalalas / 100).toFixed(2) : ""} dir="ltr" className={fieldClass} /></label>
          <StorePricingTiers courses={courses.filter((candidate) => candidate.id !== course.id).map((candidate) => ({ id: candidate.id, name: `${getCourseDisplayName(candidate.shortCode, (key) => courseT(key))} · ${candidate.shortCode.toUpperCase()}` }))} initial={product?.audiencePrices ?? []} />
          <label className={labelClass}>عدد الكتب المعروض<input name="bookCount" type="number" min="0" max="999" step="1" required defaultValue={product?.bookCount ?? 0} dir="ltr" className={fieldClass} /></label>
          <div className="grid gap-4 rounded-xl border border-border p-4 sm:col-span-2"><div><p className="text-sm font-black">عينات الكتب المجانية</p><p className="mt-1 text-xs text-muted-foreground">رتّب العينات حسب المادة، وحدد ما يظهر للطالب. تُعرض صفحات البداية فقط.</p></div><label className={labelClass}>حد صفحات المعاينة لكل كتاب<input name="samplePageLimit" type="number" min="1" max="10" defaultValue="5" dir="ltr" className={fieldClass} /><span>حد أقصى 10 صفحات.</span></label>{booksBySubject.map(({ subject, books }) => <section key={subject} className="grid gap-3 rounded-xl bg-muted/20 p-3"><h3 className="font-black">{subject}</h3><div className="grid gap-3 sm:grid-cols-2">{books.map((book) => <div key={book.id} className="grid gap-2 rounded-xl border border-border bg-card p-3"><label className="flex items-center gap-2 text-sm font-bold"><input type="checkbox" name="sampleBookIds" value={book.id} defaultChecked={product?.samples.some((sample) => sample.bookId === book.id) ?? false} className="size-4 accent-brand" /><span>{book.title}</span>{product?.samples.some((sample) => sample.bookId === book.id && sample.coverMimeType) && <span className="text-[10px] text-success">غلاف مرفوع</span>}</label><StoreSampleCoverDesigner bookId={book.id} title={book.title} /></div>)}</div></section>)}{!course.books.length && <p className="text-sm text-muted-foreground">أضف كتباً لهذه الدورة أولاً.</p>}</div>
          <label className={labelClass}>صورة مربعة للمنتج<input name="cover" type="file" accept="image/png,image/jpeg,image/webp" className="text-xs file:me-3 file:rounded-lg file:border-0 file:bg-brand/10 file:px-3 file:py-2 file:font-bold file:text-brand" /><span>PNG أو JPEG أو WebP، حتى 2 MB.</span></label>
          <label className="flex items-center gap-2 text-sm font-bold"><input name="isPublished" type="checkbox" defaultChecked={product?.isPublished ?? false} className="size-4 accent-brand" />نشر المنتج في المتجر</label>
          <label className={labelClass}>جدولة إلغاء النشر (اختياري)<input name="unpublishAt" type="datetime-local" defaultValue={product?.unpublishAt ? new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Riyadh", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(product.unpublishAt).replace(" ", "T") : ""} className={fieldClass} /><span>يختفي المنتج تلقائياً من المتجر عند هذا الوقت بتوقيت الرياض.</span></label>
          <StoreAccessNoticeEditor initialMode={product?.accessEndMode ?? "OPEN"} initialDate={product?.accessEndAt ? new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Riyadh" }).format(product.accessEndAt) : ""} canExtend={product?.accessCanBeExtended ?? true} />
          <StoreFeatureEditor initial={product?.features ?? []} />
          <Button type="submit" color="brand" className="w-fit sm:col-span-2" disabled={!canEdit}>حفظ بيانات المنتج</Button>
        </form></AdminModal></PermissionGuard>

        {product && <PermissionGuard permission="COURSES_EDIT"><AdminModal title="صور آراء الطلاب ودرجاتهم" size="xl" trigger={<Button variant="outline">إدارة صور المنتج</Button>}><div className="grid gap-4 lg:grid-cols-2">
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
        </div></AdminModal></PermissionGuard>}
      </section>;
    })}


  </div>;
}
