import { StoreMediaAdminPage } from "@/components/admin/StoreMediaAdminPage";
import { getAdminMetadata } from "@/lib/seo";
export async function generateMetadata() { return getAdminMetadata("storeManagement"); }
export default function StoreReviewsPage({ searchParams }: { searchParams: Promise<{ q?: string; visibility?: string; sort?: string; page?: string }> }) { return <StoreMediaAdminPage kind="TESTIMONIAL" searchParams={searchParams}/>; }
