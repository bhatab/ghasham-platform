import Image from "next/image";
import { getLocale, getTranslations } from "next-intl/server";
import { Plus } from "lucide-react";

import { deleteStoreProductMedia, setStoreMediaVisibility } from "@/actions/admin/store";
import { AdminListFilters } from "@/components/admin/AdminListFilters";
import { AdminModal } from "@/components/admin/AdminModal";
import { AdminPagination } from "@/components/admin/AdminPagination";
import { PageHeader } from "@/components/admin/PageHeader";
import { StoreMediaForm } from "@/components/admin/StoreMediaForm";
import { Button } from "@/components/ui/button";
import { StarRating } from "@/components/ui/StarRating";
import { requireAdminUser } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { STORE_IMAGE_MAX_BYTES } from "@/lib/store-images";

type Params = { q?: string; visibility?: string; sort?: string; page?: string };
export async function StoreMediaAdminPage({ kind, searchParams }: { kind: "TESTIMONIAL" | "STUDENT_SCORE"; searchParams: Promise<Params> }) {
  await requireAdminUser({ isRootAdmin: true });
  const [{ q = "", visibility = "all", sort = "order", page: pageText = "1" }, t, locale] = await Promise.all([searchParams, getTranslations("AdminStoreMedia"), getLocale()]);
  const page = Math.max(1, Number.parseInt(pageText, 10) || 1);
  const query = q.trim().slice(0, 80);
  const review = kind === "TESTIMONIAL";
  const where = { kind, ...(visibility === "visible" ? { isVisible: true } : visibility === "hidden" ? { isVisible: false } : {}), ...(query ? { OR: [{ studentName: { contains: query } }, { reviewTextAr: { contains: query } }, { reviewTextEn: { contains: query } }, { examType: { contains: query } }] } : {}) };
  const orderBy = !review && sort === "highestScore" ? [{ score: "desc" as const }, { createdAt: "desc" as const }]
    : !review && sort === "lowestScore" ? [{ score: "asc" as const }, { createdAt: "desc" as const }]
      : sort === "newest" ? [{ createdAt: "desc" as const }]
        : sort === "oldest" ? [{ createdAt: "asc" as const }]
          : [{ sortOrder: "asc" as const }, { createdAt: "desc" as const }];
  const [items, count] = await Promise.all([
    prisma.storeProductMedia.findMany({ where, orderBy, skip: (page - 1) * 20, take: 20 }),
    prisma.storeProductMedia.count({ where }),
  ]);
  const sortOptions = [{ value: "order", label: t("displayOrder") }, { value: "newest", label: t("newest") }, { value: "oldest", label: t("oldest") }, ...(!review ? [{ value: "highestScore", label: t("highestScore") }, { value: "lowestScore", label: t("lowestScore") }] : [])];
  return <div className="space-y-6">
    <PageHeader title={t(review ? "reviewsTitle" : "scoresTitle")} actions={<AdminModal title={t(review ? "addReview" : "addScore")} size="lg" autoCloseOnSubmit={false} trigger={<Button color="brand"><Plus className="size-4" />{t(review ? "addReview" : "addScore")}</Button>}><StoreMediaForm kind={kind} maxImageBytes={STORE_IMAGE_MAX_BYTES} /></AdminModal>} />
    <AdminListFilters query={q} placeholder={t(review ? "searchReviews" : "searchScores")} filters={[{ name: "visibility", label: t("visibility"), value: visibility, options: [{ value: "all", label: t("all") }, { value: "visible", label: t("visible") }, { value: "hidden", label: t("hidden") }] }, { name: "sort", label: t("sort"), value: sort, options: sortOptions }]} />
    <section className="admin-data-table"><div className="admin-data-table-header hidden grid-cols-[6rem_2fr_1fr_1fr] gap-4 px-5 py-3 md:grid"><span>{t("image")}</span><span>{t("content")}</span><span>{t("visibility")}</span><span>{t("actions")}</span></div><div className="admin-data-table-body divide-y divide-border">{items.map((item) => {
      const examLabel = t(item.examType === "EARLY" ? "early" : "standard");
      return <article key={item.id} className="admin-data-table-row grid grid-cols-[6rem_2fr_1fr_1fr] gap-4 px-5 py-4 md:items-center">
        <div data-label={t("image")}>{item.imageMimeType ? <Image src={`/api/store/media/${item.id}`} alt={review ? item.studentName ?? t("reviewAlt") : `${examLabel} ${item.score ?? ""}`} width={72} height={72} unoptimized className="size-[72px] rounded-xl border border-border bg-background object-contain" /> : <span className="grid size-[72px] place-items-center rounded-xl bg-brand/10 text-xs text-brand">{t("textOnly")}</span>}</div>
        <div data-label={t("content")} className="min-w-0"><p className="font-black">{review ? item.studentName : examLabel}</p>{review ? <><StarRating value={item.rating ?? 0} /><p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{locale === "en" ? item.reviewTextEn || item.reviewTextAr : item.reviewTextAr}</p></> : <p className="mt-1 text-sm text-muted-foreground">{t("score")}: {item.score}</p>}<p className="mt-1 text-xs text-muted-foreground">{t("sortOrder")}: {item.sortOrder}</p></div>
        <div data-label={t("visibility")} className="text-sm font-bold">{t(item.isVisible ? "visible" : "hidden")}</div>
        <div data-label={t("actions")} className="flex flex-wrap gap-2"><form action={setStoreMediaVisibility}><input type="hidden" name="id" value={item.id} /><input type="hidden" name="isVisible" value={String(!item.isVisible)} /><Button type="submit" size="sm" variant="outline">{t(item.isVisible ? "hide" : "show")}</Button></form><AdminModal title={t("delete")} size="sm" trigger={<Button size="sm" variant="outline" color="destructive">{t("delete")}</Button>}><form action={deleteStoreProductMedia} className="grid gap-4"><input type="hidden" name="id" value={item.id} /><p className="text-sm">{t("deleteConfirm")}</p><Button type="submit" color="destructive">{t("delete")}</Button></form></AdminModal></div>
      </article>;
    })}{!items.length && <p className="p-10 text-center text-sm text-muted-foreground">{t("empty")}</p>}</div></section>
    <AdminPagination page={page} totalPages={Math.max(1, Math.ceil(count / 20))} previousLabel={t("previous")} nextLabel={t("next")} ariaLabel={t("pagination")} baseQuery={new URLSearchParams({ ...(q ? { q } : {}), ...(visibility !== "all" ? { visibility } : {}), ...(sort !== "order" ? { sort } : {}) })} />
  </div>;
}
