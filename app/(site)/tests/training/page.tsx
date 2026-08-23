import { redirect } from "next/navigation";

import TrainingTestsDashboard from "@/components/tests/TrainingTestsDashboard";
import { getCurrentUser } from "@/lib/auth";

export default async function TrainingTestsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return <TrainingTestsDashboard />;
}
