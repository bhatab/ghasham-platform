import { StoreMediaAdminPage } from "@/components/admin/StoreMediaAdminPage";
import { getAdminMetadata } from "@/lib/seo";
export async function generateMetadata() { return getAdminMetadata("storeManagement"); }
export default function StoreReviewsPage() { return <StoreMediaAdminPage kind="TESTIMONIAL"/>; }
