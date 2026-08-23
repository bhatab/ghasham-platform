import { redirect } from "next/navigation";

export default function LegacyAllowlistPage() {
  redirect("/admin/students");
}
