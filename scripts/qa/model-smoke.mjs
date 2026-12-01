/** Read-only QA coverage of every Prisma table and seeded application invariants. */
import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import { qaClient, ensure } from "./client.mjs";

const prisma = qaClient();
try {
  const schema = readFileSync(new URL("../../prisma/schema.prisma", import.meta.url), "utf8");
  const names = Array.from(schema.matchAll(/^model\s+(\w+)\s*\{/gmu), (match) => match[1]);
  ensure(names.length > 30, "No Prisma models found or incomplete schema");
  const errors = [];
  for (const name of names) {
    const delegate = prisma[name[0].toLowerCase() + name.slice(1)];
    try {
      ensure(delegate && typeof delegate.findFirst === "function", `Missing Prisma delegate ${name}`);
      await delegate.findFirst();
      console.log(`PASS ${name}`);
    } catch (error) {
      errors.push(`${name}: ${error.message}`);
    }
  }
  ensure(errors.length === 0, `Prisma table checks failed:\n${errors.join("\n")}`);

  // No special QA course prefix is necessary: production-shaped codes are used.
  ensure(await prisma.auditLog.count({ where: { action: "QA_SEED" } }) === 1,
    "QA dataset missing: run ./scripts/qa.sh init before model tests");
  const courses = await prisma.availableCourses.findMany({
    include: {
      curricula: {
        include: {
          book: true,
          sections: {
            include: {
              lessons: {
                include: {
                  videos: { include: { instructor: true } },
                  practiceQuestions: { include: { explanationVideos: { include: { instructor: true } } } },
                },
              },
            },
          },
        },
      },
      activatedCourses: true,
      instructors: true,
    },
  });
  ensure(courses.length === 3, "Expected 3 QA courses");
  let pdfCount = 0, videoCount = 0, questionCount = 0, imageCount = 0;
  for (const course of courses) {
    ensure(/^A[EN]\d{4}$/.test(course.shortCode), `Noncanonical Tahsili code: ${course.shortCode}`);
    ensure(course.activatedCourses.length > 0, `${course.shortCode} has no enrolled students`);
    ensure(course.curricula.length === 4, `Expected four subject curricula for ${course.shortCode}`);
    ensure(new Set(course.curricula.map((c) => c.subject)).size === 4, "Missing Tahsili subject");
    ensure(course.curricula.every((c) => c.groupId === course.mockTestCurriculumGroupId &&
      c.groupId === course.quickTestCurriculumGroupId && c.isUnified && c.hasOnlineTests && c.isVisible),
      "Test builder or mock source is invalid");
    const perSubject = new Map();
    for (const curriculum of course.curricula) {
      const book = curriculum.book;
      ensure(book?.filePath?.startsWith(`/api/files/books/${book.id}/`), "Missing protected book URL");
      ensure(book.metadataTemplateVersion === 2 && Number.isInteger(book.metadataOffset), "Book not PDF-tracking ready");
      const file = path.join(process.cwd(), "storage/books", `${book.id}.pdf`);
      ensure(statSync(file).size > 500 && readFileSync(file).subarray(0, 5).toString("ascii") === "%PDF-", "Book file missing or invalid");
      pdfCount++;
      let subjectCount = 0;
      for (const section of curriculum.sections) {
        ensure(section.lessons.length > 0, "Section has no lessons");
        for (const lesson of section.lessons) {
          ensure(lesson.videos.length > 0, "Lesson has no videos");
          ensure(lesson.videos.filter((v) => v.isDefault).length === 1, "Lesson has no unique default video");
          for (const video of lesson.videos) {
            ensure(video.instructor.courseId === course.id && video.instructor.subject === curriculum.subject, "Lesson video has wrong teacher subject/course");
            ensure(/^[A-Za-z0-9_-]{11}$/.test(video.youtubeVideoId), "Invalid video reference");
            videoCount++;
          }
          ensure(lesson.practiceQuestions.length >= 4,
            `Incomplete practice question bank in lesson ${lesson.id}: found ${lesson.practiceQuestions.length}, expected at least 4`);
          for (const question of lesson.practiceQuestions) {
            subjectCount++; questionCount++;
            ensure(question.correctOption >= 0 && question.correctOption <= 3, "Invalid correct option");
            if (question.imageData) {
              ensure(question.imageMimeType === "image/png" && Buffer.from(question.imageData).subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")), "Invalid question PNG");
              imageCount++;
            }
            for (const v of question.explanationVideos) {
              ensure(v.instructor.courseId === course.id && v.instructor.subject === curriculum.subject, "Question explanation has wrong teacher subject/course");
            }
          }
        }
      }
      perSubject.set(curriculum.subject, subjectCount);
    }
    ensure(perSubject.get("math") >= 30 && perSubject.get("physics") >= 30 &&
      perSubject.get("chemistry") >= 25 && perSubject.get("biology") >= 25,
      "Insufficient questions for a 110-question mock test");
  }
  const free = await prisma.freeBook.findFirstOrThrow({ where: { title: { startsWith: "QA -" } } });
  ensure(free.filePath === `/api/free-content/books/${free.id}`, "Incorrect free-book URL");
  ensure(readFileSync(path.join(process.cwd(), "storage/free-books", `${free.id}.pdf`)).subarray(0, 5).toString("ascii") === "%PDF-", "Free PDF missing or invalid");
  ensure(await prisma.user.count({ where: { isAdmin: true, isActive: true } }) >= 3, "Missing administrators");
  ensure(await prisma.user.count({ where: { isAdmin: false } }) >= 18, "Missing students");
  ensure(await prisma.trainingTest.count({ where: { status: "completed" } }) > 0, "Missing completed tests");
  ensure(await prisma.trainingTest.count({ where: { status: "active" } }) > 0, "Missing active tests");
  for (const model of ["trainingTestQuestion", "trainingTestAnswer", "trainingTestAnswerMutation", "lessonProgress", "freeExplanation", "freeTestSource", "reviewBoxQuestion", "bookDownload", "knownAllowed", "pendingRegistration", "lessonQuestionAnswer"]) {
    ensure(await prisma[model].count() > 0, `Unseeded application flow: ${model}`);
  }
  console.log(`PASS ${courses.length} courses, ${pdfCount + 1} PDF files, ${videoCount} videos, ${questionCount} questions, ${imageCount} question PNGs`);
  console.log(`PASS ${names.length}/${names.length} Prisma tables queryable`);
  console.log("NOTE: Telegram/provider credentials and external API tokens are intentionally not seeded or exercised.");
  console.log("NOTE: YouTube playback must be checked separately with real video IDs.");
} catch (error) {
  console.error(`QA database tests failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
