import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import TrainingTestPrep from "@/components/tests/TrainingTestPrep";
import { getCurrentUser } from "@/lib/auth";
import { getSelectedCourse } from "@/lib/courses";
import { getCourseDisplayName } from "@/lib/course-code";
import { getTestPrepSubjectGroups } from "@/lib/test-prep";

export default async function TrainingTestsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const myContentT = await getTranslations("MyContent");
  const { selectedCourse } = await getSelectedCourse(user);
  const subjectGroups = await getTestPrepSubjectGroups(selectedCourse?.id ?? null);
  const courseName = selectedCourse
    ? getCourseDisplayName(selectedCourse.shortCode, (key) => myContentT(key))
    : null;

  return (
    <TrainingTestPrep
      courseName={courseName}
      mode="training"
      subjects={subjectGroups}
    />
  );
}
