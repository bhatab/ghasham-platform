/** Client/server-safe test-prep content descriptors. */
export type TestPrepSubjectKey = "math" | "physics" | "chemistry" | "biology";

export interface TestPrepLessonItem {
  id: string;
  title: string;
  sectionTitle: string;
  questionCount: number;
}

export interface TestPrepContentSubject {
  key: TestPrepSubjectKey;
  curriculumId: string;
  lessons: TestPrepLessonItem[];
}

export interface TestPrepContentGroup {
  id: string;
  name: string;
  subjects: TestPrepContentSubject[];
  lessonCount: number;
}
