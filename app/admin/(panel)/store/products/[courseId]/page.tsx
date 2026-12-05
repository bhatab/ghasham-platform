import Image from "next/image";
import { AdminBackButton } from "@/components/admin/AdminBackButton";
import { PageHeader } from "@/components/admin/PageHeader";
import { PermissionGuard } from "@/components/admin/PermissionGuard";
import { StoreProductForm } from "@/components/admin/StoreProductForm";
import { AdminToggleField } from "@/components/admin/AdminToggleField";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { notFound } from "next/navigation";
import { StoreSampleCoverDesigner } from "@/components/store/StoreSampleCoverDesigner";
import { StorePricingTiers } from "@/components/admin/StorePricingTiers";
import { StoreFeatureEditor } from "@/components/admin/StoreFeatureEditor";
import { StoreAccessNoticeEditor } from "@/components/admin/StoreAccessNoticeEditor";
import { requireAdminUser } from "@/lib/admin";
import { getCourseDisplayName } from "@/lib/course-code";
import { getStoreProductTitle } from "@/lib/store-product-title";
import prisma from "@/lib/prisma";
import { getAdminMetadata } from "@/lib/seo";
import { getLocale, getTranslations } from "next-intl/server";

export async function generateMetadata() { return getAdminMetadata("storeManagement"); }

const fieldClass = "min-h-11 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none focus:border-brand";
const labelClass = "grid gap-2 text-xs font-bold text-muted-foreground";

export default async function AdminStoreProductPage({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  const { user } = await requireAdminUser({ permission: "COURSES_VIEW" });
  const [t, courseT, subjectT, coverTAr, coverTEn, locale, courses] = await Promise.all([
    getTranslations("AdminStoreProductEditor"),
    getTranslations("MyContent"),
    getTranslations("Admin"),
    getTranslations({ locale: "ar", namespace: "AdminStoreProductEditor" }),
    getTranslations({ locale: "en", namespace: "AdminStoreProductEditor" }),
    getLocale(),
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
          descriptionAr: true, descriptionEn: true, priceHalalas: true, existingStudentPriceHalalas: true,
          compareAtHalalas: true, isPublished: true, unpublishAt: true, accessEndMode: true, accessEndAt: true, accessCanBeExtended: true, coverMimeType: true, updatedAt: true,
          audiencePrices: { select: { audienceCourseId: true, priceHalalas: true, compareAtHalalas: true } },
          features: { orderBy: { sortOrder: "asc" }, select: { labelAr: true, labelEn: true } },
          samples: { select: { bookId: true, title: true, pageLimit: true, previewFileName: true, coverMimeType: true } },
        } },
      },
    }),

  ]);
  if (!courses.some((course) => course.id === courseId)) notFound();
  const subjectNames: Record<string, string> = {
    math: subjectT("math"), physics: subjectT("physics"),
    chemistry: subjectT("chemistry"), biology: subjectT("biology"),
  };
  const subjectName = (subject: string | null) => subject ? subjectNames[subject] ?? t("unknownSubject") : t("unknownSubject");
  const listFormat = new Intl.ListFormat(locale === "ar" ? "ar-SA" : "en-US");

  return <div className="space-y-6">
    <PageHeader title={t("title")} description={t("description")} actions={<AdminBackButton href="/admin/store/products" label={t("back")} />} />
    {!courses.length && <p className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">{t("empty")}</p>}
    {courses.filter((course) => course.id === courseId).map((course) => {
      const product = course.storeProduct;
      const englishCover = course.shortCode[0]?.toUpperCase() === "E";
      const coverT = englishCover ? coverTEn : coverTAr;
      const booksBySubject = [...new Set(course.books.map((book) => book.subject))].map((subject) => ({ subject, books: course.books.filter((book) => book.subject === subject) }));
      return <section key={course.id} className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-lg font-black">{getCourseDisplayName(course.shortCode, (key) => courseT(key))}</h2><p className="mt-1 text-xs text-muted-foreground">{product?.isPublished ? t("published") : t("draft")}</p></div>
          {product?.coverMimeType && <Image src={`/api/store/products/${product.id}/image?v=${product.updatedAt.getTime()}`} alt={t("imageAlt")} width={76} height={76} unoptimized className="size-16 rounded-xl border border-border object-cover" />}
        </div>
        <section className="grid gap-3 rounded-xl border border-border bg-muted/10 p-4 sm:grid-cols-2"><div className="sm:col-span-2"><h3 className="font-black">{t("teachersHeading")}</h3><p className="mt-1 text-xs text-muted-foreground">{t("teachersHint")}</p></div>{[...new Set(course.instructors.map((teacher) => teacher.subject))].map((subject) => <div key={subject} className="rounded-xl border border-border bg-card p-3"><p className="text-xs font-black text-brand">{subjectName(subject)}</p><p className="mt-2 text-sm font-bold">{listFormat.format(course.instructors.filter((teacher) => teacher.subject === subject).map((teacher) => teacher.name))}</p></div>)}{!course.instructors.length && <p className="text-sm text-muted-foreground">{t("noTeachers")}</p>}</section>
        <PermissionGuard permission="COURSES_EDIT"><StoreProductForm>
          <input type="hidden" name="courseId" value={course.id} />
          <div className="rounded-xl bg-muted/30 p-3 text-sm sm:col-span-2"><p className="font-bold">{t("derivedName")}</p><p className="mt-1 text-muted-foreground">{getStoreProductTitle(course.shortCode) ?? t("invalidProductCode")}</p><p className="mt-1 text-xs text-muted-foreground">{t("nameSource", { code: course.shortCode })}</p></div>
          <label className={labelClass}>{t("subtitleAr")}<Input name="subtitleAr" maxLength={240} defaultValue={product?.subtitleAr ?? ""} className={fieldClass} /></label>
          <label className={labelClass}>{t("subtitleEn")}<Input name="subtitleEn" maxLength={240} defaultValue={product?.subtitleEn ?? ""} dir="ltr" className={fieldClass} /></label>
          <label className={labelClass}>{t("descriptionAr")}<Textarea name="descriptionAr" rows={3} maxLength={10_000} defaultValue={product?.descriptionAr ?? ""} className={fieldClass} /></label>
          <label className={labelClass}>{t("descriptionEn")}<Textarea name="descriptionEn" rows={3} maxLength={10_000} defaultValue={product?.descriptionEn ?? ""} dir="ltr" className={fieldClass} /></label>
          <label className={labelClass}>{t("basePrice")}<Input name="price" type="number" min="0" step="0.01" inputMode="decimal" required defaultValue={product ? (product.priceHalalas / 100).toFixed(2) : ""} dir="ltr" className={fieldClass} /></label>
          <label className={labelClass}>{t("compareAt")}<Input name="compareAtPrice" type="number" min="0.01" step="0.01" inputMode="decimal" defaultValue={product?.compareAtHalalas ? (product.compareAtHalalas / 100).toFixed(2) : ""} dir="ltr" className={fieldClass} /></label>
          <StorePricingTiers courses={courses.filter((candidate) => candidate.id !== course.id).map((candidate) => ({ id: candidate.id, name: `${getCourseDisplayName(candidate.shortCode, (key) => courseT(key))} · ${candidate.shortCode.toUpperCase()}` }))} initial={product?.audiencePrices ?? []} />
          <p className="text-sm font-bold text-muted-foreground">{t("bookCount", {count: course.books.length})}</p>
          <div className="grid gap-4 rounded-xl border border-border p-4 sm:col-span-2"><div><p className="text-sm font-black">{t("samplesHeading")}</p><p className="mt-1 text-xs text-muted-foreground">{t("samplesHint")}</p></div>{booksBySubject.map(({ subject, books }) => <section key={subject} className="grid gap-3 rounded-xl bg-muted/20 p-3"><h3 className="font-black">{subjectName(subject)}</h3><div className="grid gap-3 sm:grid-cols-2">{books.map((book) => <div key={book.id} className="grid gap-2 rounded-xl border border-border bg-card p-3"><label className="flex items-center gap-2 text-sm font-bold"><input type="checkbox" name="sampleBookIds" value={book.id} defaultChecked={product?.samples.some((sample) => sample.bookId === book.id) ?? false} className="size-4 accent-brand" /><span>{book.title}</span>{product?.samples.some((sample) => sample.bookId === book.id && sample.coverMimeType) && <span className="text-[10px] text-success">{t("coverUploaded")}</span>}</label><label className={labelClass}>{t("sampleTitle")}<Input name={`sampleTitle-${book.id}`} maxLength={180} defaultValue={product?.samples.find((sample) => sample.bookId === book.id)?.title ?? book.title}/></label><label className={labelClass}>{t("samplePdf")}<Input name={`samplePreview-${book.id}`} type="file" accept="application/pdf" className={fieldClass}/><span>{product?.samples.find((sample) => sample.bookId === book.id)?.previewFileName ?? t("noPreview")}</span></label><label className={labelClass}>{t("pageLimit")}<Input name={`samplePageLimit-${book.id}`} type="number" min="1" max="10" defaultValue={product?.samples.find((sample) => sample.bookId === book.id)?.pageLimit ?? 5}/></label><StoreSampleCoverDesigner bookId={book.id} title={book.title} coverBrand={coverT("coverBrand")} coverCaption={coverT("coverCaption")} coverDirection={englishCover ? "ltr" : "rtl"} /></div>)}</div></section>)}{!course.books.length && <p className="text-sm text-muted-foreground">{t("noBooks")}</p>}</div>
          <p className="text-sm text-muted-foreground sm:col-span-2">{t("automaticImage")}</p>
          <AdminToggleField name="isPublished" label={t("publish")} defaultChecked={product?.isPublished ?? false} />
          <label className={labelClass}>{t("unpublishAt")}<Input name="unpublishAt" type="datetime-local" defaultValue={product?.unpublishAt ? new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Riyadh", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(product.unpublishAt).replace(" ", "T") : ""} className={fieldClass} /><span>{t("unpublishHint")}</span></label>
          <StoreAccessNoticeEditor initialMode={product?.accessEndMode ?? "OPEN"} initialDate={product?.accessEndAt ? new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Riyadh" }).format(product.accessEndAt) : ""} />
          <StoreFeatureEditor initial={product?.features ?? []} />

        </StoreProductForm></PermissionGuard>


      </section>;
    })}


  </div>;
}
