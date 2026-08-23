import { redirect } from "next/navigation";

export default async function AdminCoursePage({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  redirect(`/admin/courses/${courseId}/curricula`);
}
