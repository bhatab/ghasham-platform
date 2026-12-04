import Image from "next/image";
import { getLocale, getTranslations } from "next-intl/server";
import { Plus } from "lucide-react";
import { deleteStoreProductMedia, saveStoreProductMedia, setStoreMediaVisibility } from "@/actions/admin/store";
import { AdminListFilters } from "@/components/admin/AdminListFilters";
import { AdminModal } from "@/components/admin/AdminModal";
import { AdminPagination } from "@/components/admin/AdminPagination";
import { AdminSelectField } from "@/components/admin/AdminSelectField";
import { PageHeader } from "@/components/admin/PageHeader";
import { SquareImageUpload } from "@/components/admin/SquareImageUpload";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { requireAdminUser } from "@/lib/admin";
import prisma from "@/lib/prisma";

const field = "grid gap-2 text-sm font-bold";
const upload = "text-xs file:me-3 file:rounded-lg file:border-0 file:bg-brand/10 file:px-3 file:py-2 file:font-bold file:text-brand";
type Params = { q?: string; visibility?: string; sort?: string; page?: string };
export async function StoreMediaAdminPage({ kind, searchParams }: { kind: "TESTIMONIAL" | "STUDENT_SCORE"; searchParams: Promise<Params> }) {
  await requireAdminUser({ isRootAdmin: true });
  const [{ q = "", visibility = "all", sort = "order", page: pageText = "1" }, t, locale] = await Promise.all([searchParams, getTranslations("AdminStoreMedia"), getLocale()]);
  const page = Math.max(1, Number.parseInt(pageText, 10) || 1);
  const query = q.trim().slice(0, 80);
  const where = { kind, ...(visibility === "visible" ? { isVisible: true } : visibility === "hidden" ? { isVisible: false } : {}), ...(query ? { OR: [{ studentName: { contains: query } }, { reviewTextAr: { contains: query } }, { reviewTextEn: { contains: query } }, { examType: { contains: query } }] } : {}) };
  const [items, count] = await Promise.all([
    prisma.storeProductMedia.findMany({ where, orderBy: sort === "newest" ? [{ createdAt: "desc" }] : sort === "oldest" ? [{ createdAt: "asc" }] : [{ sortOrder: "asc" }, { createdAt: "desc" }], skip: (page - 1) * 20, take: 20 }),
    prisma.storeProductMedia.count({ where }),
  ]);
  const review = kind === "TESTIMONIAL";
  return <div className="space-y-6">
    <PageHeader title={t(review ? "reviewsTitle" : "scoresTitle")} description={t(review ? "reviewsDescription" : "scoresDescription")} actions={<AdminModal title={t(review ? "addReview" : "addScore")} size="lg" trigger={<Button color="brand"><Plus className="size-4" />{t(review ? "addReview" : "addScore")}</Button>}><form action={saveStoreProductMedia} className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="kind" value={kind} />
      <label className={field}>{t("sortOrder")}<Input name="sortOrder" type="number" min="0" max="10000" defaultValue="0" dir="ltr" /></label>
      {review ? <><label className={field}>{t("studentName")}<Input name="studentName" required maxLength={180} /></label><label className={field}>{t("rating")}<Input name="rating" type="number" min="1" max="5" step="1" required dir="ltr" /></label><label className={`${field} sm:col-span-2`}>{t("reviewAr")}<Textarea name="reviewTextAr" required maxLength={10000} rows={4} /></label><label className={`${field} sm:col-span-2`}>{t("reviewEn")}<Textarea name="reviewTextEn" maxLength={10000} rows={3} dir="ltr" /></label></> : <><AdminSelectField name="examType" label={t("examType")} defaultValue="EARLY" options={[{value:"EARLY",label:t("early")},{value:"STANDARD",label:t("standard")}]}/><label className={field}>{t("score")}<Input name="score" type="number" min="0" max="1000" required dir="ltr" /></label><p className="text-xs text-muted-foreground sm:col-span-2">{t("scoreHint")}</p></>}
      <label className={`${field} sm:col-span-2`}>{t(review ? "optionalImage" : "requiredImage")}{review ? <input name="image" type="file" accept="image/png,image/jpeg,image/webp" className={upload} /> : <SquareImageUpload name="image" required className={upload} />}</label>
      <Button type="submit" color="brand" className="sm:col-span-2">{t("save")}</Button>
    </form></AdminModal>} />
    <AdminListFilters query={q} placeholder={t("search")} filters={[{name:"visibility",label:t("visibility"),value:visibility,options:[{value:"all",label:t("all")},{value:"visible",label:t("visible")},{value:"hidden",label:t("hidden")}]},{name:"sort",label:t("sort"),value:sort,options:[{value:"order",label:t("displayOrder")},{value:"newest",label:t("newest")},{value:"oldest",label:t("oldest")}]}]}/>
    <section className="admin-data-table"><div className="admin-data-table-header hidden grid-cols-[6rem_2fr_1fr_1fr] gap-4 px-5 py-3 md:grid"><span>{t("image")}</span><span>{t("content")}</span><span>{t("visibility")}</span><span>{t("actions")}</span></div><div className="admin-data-table-body divide-y divide-border">{items.map((item) => <article key={item.id} className="admin-data-table-row grid grid-cols-[6rem_2fr_1fr_1fr] gap-4 px-5 py-4 md:items-center"><div data-label={t("image")}>{item.imageMimeType ? <Image src={`/api/store/media/${item.id}`} alt={review ? item.studentName ?? t("reviewAlt") : `${item.examType} ${item.score ?? ""}`} width={72} height={72} unoptimized className="size-[72px] rounded-xl border border-border object-cover" /> : <span className="grid size-[72px] place-items-center rounded-xl bg-brand/10 text-xs text-brand">{t("textOnly")}</span>}</div><div data-label={t("content")} className="min-w-0"><p className="font-black">{review ? `${item.studentName} · ${"★".repeat(item.rating ?? 0)}` : item.examType === "EARLY" ? t("early") : t("standard")}</p>{review && <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{locale === "en" ? item.reviewTextEn || item.reviewTextAr : item.reviewTextAr}</p>}<p className="mt-1 text-xs text-muted-foreground">{t("sortOrder")}: {item.sortOrder}</p></div><div data-label={t("visibility")} className="text-sm font-bold">{t(item.isVisible ? "visible" : "hidden")}</div><div data-label={t("actions")} className="flex flex-wrap gap-2"><form action={setStoreMediaVisibility}><input type="hidden" name="id" value={item.id}/><input type="hidden" name="isVisible" value={String(!item.isVisible)}/><Button type="submit" size="sm" variant="outline">{t(item.isVisible ? "hide" : "show")}</Button></form><AdminModal title={t("delete")} size="sm" trigger={<Button size="sm" variant="outline" color="destructive">{t("delete")}</Button>}><form action={deleteStoreProductMedia} className="grid gap-4"><input type="hidden" name="id" value={item.id}/><p className="text-sm">{t("deleteConfirm")}</p><Button type="submit" color="destructive">{t("delete")}</Button></form></AdminModal></div></article>)}{!items.length && <p className="p-10 text-center text-sm text-muted-foreground">{t("empty")}</p>}</div></section>
    <AdminPagination page={page} totalPages={Math.max(1,Math.ceil(count/20))} previousLabel={t("previous")} nextLabel={t("next")} ariaLabel={t("pagination")} baseQuery={new URLSearchParams({...(q?{q}:{}),...(visibility!=="all"?{visibility}:{}),...(sort!=="order"?{sort}:{})})}/>
  </div>;
}
