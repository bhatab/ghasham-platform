import { redirect } from "next/navigation";

import TrainingTestsHistory from "@/components/tests/TrainingTestsHistory";
import { getCurrentUser } from "@/lib/auth";

export default async function TrainingTestsHistoryPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return <TrainingTestsHistory />;
}
