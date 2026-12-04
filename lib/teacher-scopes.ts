import type { BookSubject } from "@/app/generated/prisma/enums";

export type TeacherScope = { courseId: string; subject: BookSubject; shortCode: string };
type AssignmentRow = { courseId: string; subject: BookSubject | null; course: { shortCode: string } };

export function uniqueTeacherScopes(rows: AssignmentRow[]): TeacherScope[] {
  const seen = new Set<string>();
  return rows.flatMap((row) => {
    if (!row.subject) return [];
    const key = `${row.courseId}:${row.subject}`;
    if (seen.has(key)) return [];
    seen.add(key);
    return [{ courseId: row.courseId, subject: row.subject, shortCode: row.course.shortCode }];
  });
}
