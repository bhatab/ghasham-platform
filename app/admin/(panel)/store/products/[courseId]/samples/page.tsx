import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { AdminBackButton } from "@/components/admin/AdminBackButton";
import { PageHeader } from "@/components/admin/PageHeader";
import { StorePdfSamplesManager } from "@/components/admin/StorePdfSamplesManager";
import { getAdminCourseActor } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { getAdminMetadata } from "@/lib/seo";

export async function generateMetadata() { return getAdminMetadata("storeManagement"); }

export default async function AdminStoreSamplesPage({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  const actor = await getAdminCourseActor(courseId, { permission: "COURSES_EDIT" });
  if (!actor) notFound();
  const [t, product] = await Promise.all([getTranslations("AdminStoreSamples"), prisma.storeProduct.findUnique({ where: { courseId }, select: { pdfSamples: { orderBy: [{ subject: "asc" }, { sortOrder: "asc" }, { id: "asc" }], select: { id: true, subject: true, title: true, previewFileName: true, pageLimit: true, sortOrder: true, isVisible: true } } } })]);
  return <div className="space-y-6"><PageHeader title={t("title")} description={t("description")} actions={<AdminBackButton href={`/admin/store/products/${courseId}`} label={t("back")} />} />{product ? <StorePdfSamplesManager courseId={courseId} samples={product.pdfSamples} /> : <p className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">{t("saveProductFirst")}</p>}</div>;
}
