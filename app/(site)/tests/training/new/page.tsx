import { redirect } from "next/navigation";

import TestBuilder from "@/components/tests/TestBuilder";
import { getCurrentUser } from "@/lib/auth";
import { getSelectedCourse } from "@/lib/courses";
import { getTestPrepContentGroups } from "@/lib/test-prep";

export default async function NewTrainingTestPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const { selectedCourse } = await getSelectedCourse(user);
  const contents = await getTestPrepContentGroups(selectedCourse?.id ?? null);

  return <TestBuilder mode="training" contents={contents} />;
}
