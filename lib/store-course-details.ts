type Book = { title: string; subject: string; filePath: string | null };
type Curriculum = { name: string; subject: string; hasBooks: boolean; bookVisible: boolean; hasOnlineTests: boolean; book: { title: string; filePath: string | null; isVisible: boolean } | null };
type Instructor = { name: string; phone: string | null; subject: string | null };

export function deriveStoreCourseDetails(input: { books: Book[]; curricula: Curriculum[]; instructors: Instructor[] }) {
  const books = [
    ...input.curricula.filter((item) => item.hasBooks && item.bookVisible).map((item) => ({ subject: item.subject, title: item.book?.isVisible ? item.book.title : item.name, available: Boolean(item.book?.isVisible && item.book.filePath) })),
    ...input.books.map((item) => ({ subject: item.subject, title: item.title, available: Boolean(item.filePath) })),
  ];
  const instructors = input.instructors.filter((item, index, all) => all.findIndex((other) => other.subject === item.subject && (other.phone && item.phone ? other.phone === item.phone : other.name === item.name)) === index).map(({ name, subject }) => ({ name, subject }));
  const instructorCount = new Set(input.instructors.map((item) => item.phone || item.name.trim())).size;
  return { books, availableCount: books.filter((book) => book.available).length, instructors, instructorCount, onlineTests: input.curricula.some((item) => item.hasOnlineTests) };
}
