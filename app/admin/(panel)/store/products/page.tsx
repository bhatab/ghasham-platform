import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { AdminListFilters } from "@/components/admin/AdminListFilters";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/components/ui/button";
import { requireAdminUser } from "@/lib/admin";
import { getStoreProductTitle } from "@/lib/store-product-title";
import prisma from "@/lib/prisma";
import { getAdminMetadata } from "@/lib/seo";

export async function generateMetadata() { return getAdminMetadata("storeManagement"); }
export default async function AdminStoreProductsPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  const {user} = await requireAdminUser({permission:"COURSES_VIEW"});
  const [{q="",status="all"}, t, courses] = await Promise.all([
    searchParams, getTranslations("AdminStoreProducts"),
    prisma.availableCourses.findMany({where:user.isAdmin?undefined:{activatedCourses:{some:{userId:user.id,isActive:true}}},orderBy:{shortCode:"desc"},take:200,select:{id:true,shortCode:true,books:{where:{isVisible:true,filePath:{not:null}},select:{id:true}},storeProduct:{select:{id:true,priceHalalas:true,isPublished:true,coverMimeType:true,samples:{where:{previewData:{not:null}},select:{id:true}}}}}}),
  ]);
  const normalized = q.trim().toLowerCase().slice(0,80);
  const filtered = courses.filter((course) => (!normalized || `${course.shortCode} ${getStoreProductTitle(course.shortCode) ?? ""}`.toLowerCase().includes(normalized)) && (status === "all" || status === "published" && course.storeProduct?.isPublished || status === "draft" && !course.storeProduct?.isPublished));
  return <div className="space-y-6"><PageHeader title={t("title")} description={t("description")}/><AdminListFilters query={q} placeholder={t("search")} filters={[{name:"status",label:t("status"),value:status,options:[{value:"all",label:t("all")},{value:"published",label:t("published")},{value:"draft",label:t("draft")}]}]}/><section className="admin-data-table"><div className="admin-data-table-header hidden grid-cols-[2fr_1fr_1fr_1fr_auto] gap-4 px-5 py-3 md:grid"><span>{t("product")}</span><span>{t("books")}</span><span>{t("samples")}</span><span>{t("status")}</span><span>{t("actions")}</span></div><div className="admin-data-table-body divide-y divide-border">{filtered.map((course) => <article key={course.id} className="admin-data-table-row grid grid-cols-[2fr_1fr_1fr_1fr_auto] gap-4 px-5 py-4 md:items-center"><p data-label={t("product")} className="font-black">{getStoreProductTitle(course.shortCode) ?? t("invalidCode")}</p><p data-label={t("books")} className="text-sm">{course.books.length}</p><p data-label={t("samples")} className="text-sm">{course.storeProduct?.samples.length ?? 0}</p><p data-label={t("status")} className="text-sm font-bold">{t(course.storeProduct?.isPublished ? "published" : "draft")}</p><div data-label={t("actions")}><Button asChild size="sm" variant="outline"><Link href={`/admin/store/products/${course.id}`}>{t("manage")}</Link></Button></div></article>)}{!filtered.length && <p className="p-10 text-center text-sm text-muted-foreground">{t("empty")}</p>}</div></section></div>;
}
