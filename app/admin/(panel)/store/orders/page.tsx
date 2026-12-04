import { getLocale, getTranslations } from "next-intl/server";
import { AdminListFilters } from "@/components/admin/AdminListFilters";
import { PageHeader } from "@/components/admin/PageHeader";
import { StoreOrdersList } from "@/components/admin/StoreOrdersList";
import { normalizeOrderListFilters, orderStatuses } from "@/features/admin/store/model/order-list";
import { getStoreOrderPage } from "@/features/admin/store/server/order-list";
import { requireAdminUser } from "@/lib/admin";
import { getAdminMetadata } from "@/lib/seo";

export async function generateMetadata() { return getAdminMetadata("storeManagement"); }

type Params = { q?: string; status?: string; sort?: string };

export default async function StoreOrdersPage({ searchParams }: { searchParams: Promise<Params> }) {
  await requireAdminUser({ isRootAdmin: true });
  const [params, t, locale] = await Promise.all([searchParams, getTranslations("AdminStoreOrders"), getLocale()]);
  const filters = normalizeOrderListFilters(params);
  const firstPage = await getStoreOrderPage(filters, null);

  return <div className="space-y-6">
    <PageHeader title={t("title")} description={t("description")} />
    <AdminListFilters query={filters.q} placeholder={t("search")} filters={[
      { name: "status", label: t("status"), value: filters.status, options: [{ value: "all", label: t("all") }, ...orderStatuses.map((value) => ({ value, label: t(value) }))] },
      { name: "sort", label: t("sort"), value: filters.sort, options: [
        { value: "newest", label: t("newest") }, { value: "oldest", label: t("oldest") },
        { value: "student", label: t("student") }, { value: "product", label: t("product") }, { value: "status", label: t("status") },
      ] },
    ]} />
    <StoreOrdersList key={JSON.stringify(filters)} filters={filters} firstPage={firstPage} locale={locale} />
  </div>;
}
