import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { AdminBackButton } from "@/components/admin/AdminBackButton";
import { PageHeader } from "@/components/admin/PageHeader";
import { StoreCoverManager } from "@/components/admin/StoreCoverManager";
import { getAdminCourseActor } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { getAdminMetadata } from "@/lib/seo";

export async function generateMetadata() { return getAdminMetadata("storeManagement"); }

export default async function AdminStoreCoversPage({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  if (!(await getAdminCourseActor(courseId, { permission: "COURSES_EDIT" }))) notFound();
  const [t, product] = await Promise.all([
    getTranslations("AdminStoreCovers"),
    prisma.storeProduct.findUnique({ where: { courseId }, select: {
      id: true, coverSource: true, coverMimeType: true, manualCoverUpdatedAt: true, updatedAt: true,
      coverSlots: { select: { subject: true, kind: true, imageFileName: true, legacySampleId: true, updatedAt: true } },
      coverReviews: { select: { id: true, bookTitle: true, subject: true } },
    } }),
  ]);
  const mapped = new Set(product?.coverSlots.map((slot) => slot.legacySampleId).filter(Boolean) ?? []);
  return <div className="space-y-6"><PageHeader title={t("title")} description={t("description")} actions={<AdminBackButton href={`/admin/store/products/${courseId}`} label={t("back")} />} />{product ? <StoreCoverManager courseId={courseId} productId={product.id} slots={product.coverSlots.map((slot) => ({ subject: slot.subject, kind: slot.kind, imageFileName: slot.imageFileName, updatedAt: slot.updatedAt.toISOString() }))} legacy={product.coverReviews.filter((sample) => !mapped.has(sample.id)).map((sample) => ({ id: sample.id, title: sample.bookTitle, subject: sample.subject }))} coverSource={product.coverSource} generatedAvailable={!!product.coverMimeType} manualAvailable={!!product.manualCoverUpdatedAt} updatedAt={product.updatedAt.toISOString()} /> : <p className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">{t("saveProductFirst")}</p>}</div>;
}
