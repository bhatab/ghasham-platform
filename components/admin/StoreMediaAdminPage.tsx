import Image from "next/image";
import Link from "next/link";
import { deleteStoreProductMedia, saveStoreProductMedia } from "@/actions/admin/store";
import { AdminModal } from "@/components/admin/AdminModal";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/Input";
import { SquareImageUpload } from "@/components/admin/SquareImageUpload";
import { requireAdminUser } from "@/lib/admin";
import prisma from "@/lib/prisma";

const field = "grid gap-2 text-xs font-bold text-muted-foreground";
const uploadClass = "text-xs file:me-3 file:rounded-lg file:border-0 file:bg-brand/10 file:px-3 file:py-2 file:font-bold file:text-brand";

export async function StoreMediaAdminPage({ kind }: { kind: "TESTIMONIAL" | "STUDENT_SCORE" }) {
  const { user } = await requireAdminUser({ permission: "COURSES_VIEW" });
  if (!user.isAdmin) return null;
  const [products, items] = await Promise.all([
    prisma.storeProduct.findMany({ orderBy: { createdAt: "desc" }, select: { id: true, titleAr: true } }),
    prisma.storeProductMedia.findMany({ where: { kind }, orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }], take: 300, include: { product: { select: { titleAr: true } } } }),
  ]);
  const isReview = kind === "TESTIMONIAL";
  const title = isReview ? "إدارة آراء الطلاب" : "إدارة درجات الطلاب";
  return <div className="space-y-6"><PageHeader title={title} description={isReview ? "أضف رأياً موثقاً باسم الطالب وتقييمه." : "سجّل نوع الاختبار والدرجة لاستخدامهما في الفرز والوصف البديل للصورة."}/><Link href="/admin/store" className="text-sm font-bold text-brand hover:underline">العودة إلى إدارة المتجر</Link>
    {products.length > 0 && <AdminModal title={isReview ? "إضافة رأي طالب" : "إضافة درجة طالب"} size="lg" trigger={<Button color="brand">إضافة {isReview ? "رأي" : "درجة"}</Button>}><form action={saveStoreProductMedia} className="grid gap-4 sm:grid-cols-2"><input type="hidden" name="kind" value={kind}/><label className={field}>المنتج<select name="productId" required className="min-h-11 rounded-xl border border-border bg-background px-3 text-sm font-medium text-foreground outline-none focus:border-brand focus:ring-2 focus:ring-brand/10">{products.map((product)=><option key={product.id} value={product.id}>{product.titleAr}</option>)}</select></label><label className={field}>ترتيب العرض<Input name="sortOrder" type="number" min="0" max="10000" defaultValue="0" dir="ltr"/></label>
      {isReview ? <><label className={field}>اسم الطالب أو لقبه<Input name="studentName" required maxLength={180}/></label><label className={field}>التقييم من 1 إلى 5<Input name="rating" type="number" min="1" max="5" step="1" required dir="ltr"/></label><label className={`${field} sm:col-span-2`}>نص الرأي بالعربية<textarea name="reviewTextAr" required maxLength={10000} rows={4} className="rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-brand focus:ring-2 focus:ring-brand/10"/></label><label className={`${field} sm:col-span-2`}>Review in English (optional)<textarea name="reviewTextEn" maxLength={10000} rows={3} dir="ltr" className="rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-brand focus:ring-2 focus:ring-brand/10"/></label></> : <><label className={field}>نوع الاختبار<select name="examType" required className="min-h-11 rounded-xl border border-border bg-background px-3 text-sm font-medium text-foreground outline-none focus:border-brand focus:ring-2 focus:ring-brand/10"><option value="EARLY">تحصيلي مبكر · من 1000</option><option value="STANDARD">تحصيلي اعتيادي · من 100</option></select></label><label className={field}>الدرجة<Input name="score" type="number" min="0" max="1000" step="1" required dir="ltr"/></label><p className="text-xs text-muted-foreground sm:col-span-2">لن نعرض الدرجة كرقم بجانب صورة الطالب؛ تُستخدم للترتيب والفرز والوصف البديل.</p></>}
      <label className={`${field} sm:col-span-2`}>{isReview ? "صورة الرأي (اختياري)" : "صورة الدرجة"}{isReview ? <input name="image" type="file" accept="image/png,image/jpeg,image/webp" className={uploadClass}/> : <SquareImageUpload name="image" required className={uploadClass}/>}<span className="font-normal">{isReview ? "يمكن إضافة صورة، أو الاكتفاء بنص الرأي والتقييم." : "تُحوّل تلقائياً إلى مربع وتُملأ المساحة بلون الصورة الغالب. PNG أو JPEG أو WebP، حتى 2 MB."}</span></label><Button color="brand" type="submit" className="sm:col-span-2">حفظ</Button></form></AdminModal>}
    {!products.length && <p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">أضف منتجاً للدورة أولاً.</p>}
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{items.map((item)=><article key={item.id} className="grid grid-cols-[5rem_1fr] gap-3 rounded-2xl border border-border bg-card p-4">{item.imageMimeType ? <Image src={`/api/store/media/${item.id}`} alt={isReview ? item.studentName ?? "رأي طالب" : `${item.examType === "EARLY" ? "تحصيلي مبكر" : "تحصيلي اعتيادي"} ${item.score ?? ""}`} width={80} height={80} unoptimized className="size-20 rounded-xl border border-border object-cover"/> : <div className="grid size-20 place-items-center rounded-xl bg-brand/10 text-xs font-bold text-brand">نص فقط</div>}<div className="min-w-0"><p className="truncate text-xs text-muted-foreground">{item.product.titleAr}</p>{isReview ? <><p className="mt-1 font-black">{item.studentName} · {"★".repeat(item.rating ?? 0)}</p><p className="mt-1 line-clamp-3 text-sm text-muted-foreground">{item.reviewTextAr}</p></> : <><p className="mt-1 font-black">{item.examType === "EARLY" ? "تحصيلي مبكر" : "تحصيلي اعتيادي"}</p><p className="mt-1 text-sm text-muted-foreground">الدرجة: {item.score}</p></>}<form action={deleteStoreProductMedia} className="mt-3"><input type="hidden" name="id" value={item.id}/><input type="hidden" name="productId" value={item.productId}/><Button type="submit" size="sm" variant="outline" color="destructive">حذف</Button></form></div></article>)}</div>
    {!items.length && products.length > 0 && <p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">لا توجد عناصر بعد.</p>}
  </div>;
}
