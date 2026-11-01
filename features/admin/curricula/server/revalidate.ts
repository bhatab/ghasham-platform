import { revalidatePath } from "next/cache";

export function refreshCurriculumPaths(courseId: string, curriculumId?: string): void {
  revalidatePath(`/admin/courses/${courseId}/curricula`);
  if (curriculumId) revalidatePath(`/admin/courses/${courseId}/curricula/${curriculumId}`);
  revalidatePath(`/admin/courses/${courseId}/books`);
  revalidatePath("/lessons");
  revalidatePath("/books");
}
