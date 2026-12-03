/** One-shot, never destructive demonstration content for a private QA database. */
import { randomBytes, randomInt, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import bcrypt from "bcrypt";
import { qaClient, ensure } from "./client.mjs";

import {
  sampleFirst, sampleLast, subjects, choice, samplePhone, courseShortCode, buildSubjectQuestion, videoIds,
} from "./fixtures.mjs";
import { parsePhoneNumberFromString } from "libphonenumber-js";
import { writeCourseBook, writeFreeBook } from "./media.mjs";
import { diagramPng } from "./diagram.mjs";

async function getCredentials() {
  // Credentials are only transferred over standard input, never CLI arguments or env files.
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  const [phone, password] = Buffer.concat(chunks).toString("utf8").split(/\r?\n/u);
  ensure(/^\+9665\d{8}$/.test(phone || ""), "Admin phone must be in +9665XXXXXXXX format.");
  ensure(password && password.length >= 10 && Buffer.byteLength(password, "utf8") <= 72 &&
    /[A-Z]/u.test(password) && /[a-z]/u.test(password) && /[0-9]/u.test(password),
    "Admin password must have 10+ characters, uppercase, lowercase and a number (max 72 bytes).");
  const parsed = parsePhoneNumberFromString(phone);
  ensure(parsed?.isValid() && parsed.number === phone,
    "Admin phone must be a valid E.164 number supported by the application login form.");
  return { phone, password };
}

async function main() {
  const { phone, password } = await getCredentials();
  const prisma = qaClient();
  try {
    // This is a seed, not a reset. Reject populated/partially seeded databases.
    const schema = readFileSync(new URL("../../prisma/schema.prisma", import.meta.url), "utf8");
    const models = Array.from(schema.matchAll(/^model\s+(\w+)\s*\{/gmu), (match) => match[1]);
    ensure(models.length > 30, "Incomplete Prisma schema; refusing to seed.");
    for (const model of models) {
      const delegateName = model[0].toLowerCase() + model.slice(1);
      ensure((await prisma[delegateName].count()) === 0,
        `QA database is not empty (${model}). Refusing to overwrite it; use a new QA volume.`);
    }

    const createdAt = new Date();
    const admin = await prisma.user.create({
      data: {
        phone, firstName: "QA", lastName: "Administrator", password: await bcrypt.hash(password, 12),
        isAdmin: true, isActive: true, mustChangePassword: false, permissions: "0",
        onboardingCompletedAt: createdAt, tourCompletedAt: createdAt,
      },
    });

    const verifyAdmin = await prisma.user.findUnique({
      where: { phone }, select: { password: true, isAdmin: true, isActive: true },
    });
    ensure(verifyAdmin?.isAdmin && verifyAdmin.isActive &&
      (await bcrypt.compare(password, verifyAdmin.password)),
      "Created root administrator does not pass the application's bcrypt login check.");

    const takenPhones = new Set([phone]);
    const sharedStudentPasswordHash = await bcrypt.hash(randomBytes(18).toString("base64url") + "Aa1", 12);
    const otherAdminPasswordHash = await bcrypt.hash(randomBytes(18).toString("base64url") + "Aa1", 12);
    const studentRecords = Array.from({ length: 18 }, (_, i) => ({
      phone: samplePhone(takenPhones), firstName: choice(sampleFirst), lastName: choice(sampleLast),
      password: sharedStudentPasswordHash, isAdmin: false, isActive: true, permissions: "0",
      gender: i % 2 === 0 ? "male" : "female", onboardingCompletedAt: createdAt,
      tourCompletedAt: createdAt,
    }));
    const otherAdmins = Array.from({ length: 2 }, (_, i) => ({
      phone: samplePhone(takenPhones), firstName: "QA", lastName: `Staff${i + 1}`,
      password: otherAdminPasswordHash, isAdmin: true, isActive: true,
      permissions: "0", mustChangePassword: true,
    }));
    await prisma.user.createMany({ data: [...studentRecords, ...otherAdmins] });
    const students = await prisma.user.findMany({
      where: { phone: { in: studentRecords.map(({ phone }) => phone) } }, select: { id: true },
    });

    const usedCodes = new Set();
    const courses = [];
    const curriculumIds = [];
    const lessonIds = [];
    const allCourseQuestionIds = [];
    const youtube = videoIds(process.env.GHASHAM_QA_VIDEO_IDS);
    const start = new Date(Date.now() - 10 * 86400000);
    const end = new Date(Date.now() + 140 * 86400000);
    // A Tahsili mock source must have all FOUR subjects and at least
    // 30/30/25/25 questions respectively (5 x 22 = 110).
    const curriculumGroups = [];
    const instructors = [];
    for (let courseIndex = 0; courseIndex < 3; courseIndex++) {
      const course = await prisma.availableCourses.create({
        data: {
          shortCode: courseShortCode(usedCodes, { tahsiliOnly: true }),
          startingDate: start, endingDate: end, isActive: true,
          periodOneExamWindowStart: new Date(Date.now() + 30 * 86400000),
          periodOneExamWindowEnd: new Date(Date.now() + 38 * 86400000),
          periodTwoExamWindowStart: new Date(Date.now() + 90 * 86400000),
          periodTwoExamWindowEnd: new Date(Date.now() + 98 * 86400000),
          periodOneDateSelectionOpen: true, periodTwoDateSelectionOpen: true,
        },
      });
      courses.push(course);
      const groupId = randomUUID();
      curriculumGroups.push(groupId);
      const courseQuestionIds = [];
        for (const [index, [subject, label]] of subjects.entries()) {
        const names = [`أ. ${choice(sampleFirst)} ${choice(sampleLast)}`, `أ. ${choice(sampleFirst)} ${choice(sampleLast)} QA`];
        const staff = [];
        for (let i = 0; i < names.length; i++) {
          const teacher = await prisma.instructor.create({
            data: { courseId: course.id, subject, name: `${names[i]} ${label}`, sortOrder: (i + 1) * 10, isActive: true },
          });
          staff.push(teacher);
          instructors.push(teacher);
        }
        const curriculum = await prisma.curriculum.create({
          data: {
            courseId: course.id, groupId, groupName: "المراجعة الشاملة", name: "المراجعة الشاملة",
            subject, isUnified: true, hasLessons: true, hasBooks: true,
            hasExplanations: true, hasOnlineTests: true,
            isVisible: true, bookVisible: true,
            sortOrder: 10, bookSortOrder: 10 + index * 10,
          },
        });
        curriculumIds.push(curriculum.id);
        await writeCourseBook({ prisma, curriculum, courseId: course.id });
        for (let sectionIndex = 0; sectionIndex < 2; sectionIndex++) {
          const section = await prisma.curriculumSection.create({
            data: { curriculumId: curriculum.id, title: `${label} - الوحدة ${sectionIndex + 1}`, sortOrder: (sectionIndex + 1) * 10 },
          });
          for (let lessonIndex = 0; lessonIndex < 4; lessonIndex++) {
            const number = sectionIndex * 4 + lessonIndex + 1;
            const lesson = await prisma.lesson.create({
              data: { sectionId: section.id, title: `${label} - الدرس ${number}`, sortOrder: (lessonIndex + 1) * 10 },
            });
            lessonIds.push(lesson.id);
            // One video per instructor, matching that instructor's actual subject.
            for (const [teacherIndex, teacher] of staff.entries()) {
              await prisma.lessonVideo.create({
                data: {
                  lessonId: lesson.id, instructorId: teacher.id,
                  youtubeVideoId: choice(youtube), isDefault: teacherIndex === 0,
                  sortOrder: (teacherIndex + 1) * 10,
                },
              });
            }
            const questionRows = Array.from({ length: 4 }, (_, n) => ({
              lessonId: lesson.id, authorId: admin.id, ...buildSubjectQuestion(subject, n, number),
              ...(n === 0 ? {
                imageData: diagramPng(randomInt(15, 74), randomInt(15, 74)),
                imageMimeType: "image/png", imageFileName: "qa-bar-chart.png",
              } : {}),
            }));
            await prisma.practiceQuestion.createMany({ data: questionRows });
            const questions = await prisma.practiceQuestion.findMany({
              where: { lessonId: lesson.id }, orderBy: { sortOrder: "asc" }, select: { id: true },
            });
            courseQuestionIds.push(...questions.map((q) => q.id));
            // Teacher explanations are linked to a teacher in the same course/subject.
            await prisma.practiceQuestionExplanationVideo.create({
              data: { questionId: questions[0].id, instructorId: staff[0].id, youtubeVideoId: choice(youtube), isDefault: true, sortOrder: 10 },
            });
          }
        }
      }
      ensure(courseQuestionIds.length === 128, "Tahsili mock fixture requires 128 source questions per course");
      allCourseQuestionIds.push(courseQuestionIds);
      await prisma.availableCourses.update({
        where: { id: course.id }, data: {
          quickTestCurriculumGroupId: groupId,
          mockTestCurriculumGroupId: groupId,
        },
      });
      await prisma.freeTestSource.create({
        data: { title: `اختبار مجاني ${course.shortCode}`, courseId: course.id, curriculumGroupId: groupId, sortOrder: courseIndex },
      });
    }

    await prisma.activatedCourses.createMany({
      data: students.flatMap((student, i) => courses.slice(0, 1 + i % courses.length).map((course) => ({
        userId: student.id, courseId: course.id, isActive: true,
        periodOneExamDate: new Date(Date.now() + 33 * 86400000),
        periodTwoExamDate: new Date(Date.now() + 93 * 86400000),
      }))),
    });
    await prisma.lessonProgress.createMany({
      data: students.slice(0, 10).map((student, i) => ({
        userId: student.id, lessonId: lessonIds[i], watchedSeconds: randomInt(35, 360),
        isCompleted: i % 2 === 0,
        completedAt: i % 2 === 0 ? new Date() : null,
      })),
    });
    await prisma.studentXpEvent.createMany({
      data: students.slice(0, 10).map((student, i) => ({
        userId: student.id, courseId: courses[0].id,
        sourceType: "lesson_completion", sourceId: lessonIds[i], xp: randomInt(10, 150),
      })),
    });
    await prisma.lessonQuestion.create({
      data: {
        userId: students[0].id, lessonId: lessonIds[0],
        content: "[QA] هل يمكن شرح هذا المثال؟",
        answer: { create: { authorId: admin.id, content: "[QA] راجع خطوات الحل في الدرس." } },
      },
    });
    const reviewBox = await prisma.reviewBox.create({
      data: { userId: students[0].id, name: "QA - أسئلة للمراجعة" },
    });
    await prisma.reviewBoxQuestion.createMany({
      data: allCourseQuestionIds[0].slice(0, 5).map((questionId) => ({ reviewBoxId: reviewBox.id, questionId })),
    });
    const questions = await prisma.practiceQuestion.findMany({
      where: { id: { in: allCourseQuestionIds[0].slice(0, 10) } },
      select: { id: true, correctOption: true },
    });
    const completedTest = await prisma.trainingTest.create({
      data: {
        userId: students[0].id, courseId: courses[0].id, contentGroupId: curriculumGroups[0],
        title: "اختبار QA مكتمل", selectedSubjects: ["math"], selectedLessonIds: lessonIds.slice(0, 3),
        selectedSubjectCount: 1, selectedLessonCount: 3,
        questionCount: questions.length, status: "completed", generationMode: "custom",
        answeredCount: questions.length, correctCount: questions.length, wrongCount: 0,
        unansweredCount: 0, scorePercent: 100, completedAt: new Date(),
        durationSeconds: 600, elapsedSeconds: 240,
      },
    });
    await prisma.trainingTestQuestion.createMany({
      data: questions.map(({ id }, position) => ({
        testId: completedTest.id, questionId: id, position, choiceOrder: [0, 1, 2, 3],
        isFlagged: position === 0, visitedAt: new Date(),
      })),
    });
    await prisma.trainingTestAnswer.createMany({
      data: questions.map(({ id, correctOption }) => ({
        userId: students[0].id, testId: completedTest.id, questionId: id,
        selectedOption: correctOption, isCorrect: true, clientAnsweredAt: new Date(), responseTimeMs: randomInt(3000, 30000),
      })),
    });
    await prisma.trainingTestAnswerMutation.create({
      data: {
        requestId: randomUUID(), userId: students[0].id, testId: completedTest.id,
        questionId: questions[0].id, selectedOption: questions[0].correctOption,
        isCorrect: true, clientAnsweredAt: new Date(), responseTimeMs: 5000,
      },
    });
    const activeTest = await prisma.trainingTest.create({
      data: {
        userId: students[1].id, courseId: courses[0].id,
        title: "اختبار QA قيد الحل", selectedSubjects: ["math"], selectedLessonIds: [lessonIds[0]],
        selectedSubjectCount: 1, selectedLessonCount: 1,
        questionCount: 4, status: "active", generationMode: "custom", expiresAt: new Date(Date.now() + 3600000),
      },
    });
    await prisma.trainingTestQuestion.createMany({
      data: questions.slice(0, 4).map(({ id }, position) => ({
        testId: activeTest.id, questionId: id, position, choiceOrder: [0, 1, 2, 3],
      })),
    });

    const freeBook = await writeFreeBook({ prisma, label: "QA - Free Study Guide" });
    await prisma.freeExplanation.create({
      data: { name: "[QA] شرح فيديو تجريبي", externalUrl: `https://www.youtube.com/watch?v=${youtube[0]}`, sortOrder: 10 },
    });
    const firstBook = await prisma.books.findFirstOrThrow({ where: { courseId: courses[0].id } });
    await prisma.bookDownload.createMany({ data: [
      { userId: students[0].id, bookId: firstBook.id, fileName: "qa-sample.pdf", status: "success", completedAt: new Date() },
      { userId: students[1].id, bookId: firstBook.id, fileName: "qa-sample.pdf", status: "failed", failureCode: "DOWNLOAD_PREPARATION_FAILED", completedAt: new Date() },
      { userId: students[2].id, bookId: firstBook.id, fileName: "qa-sample.pdf", status: "blocked", failureCode: "NO_ACCESS", completedAt: new Date() },
    ] });
    await prisma.auditLog.create({ data: { action: "QA_SEED", metadata: { synthetic: true, version: 2 } } });
    await prisma.knownAllowed.create({
      data: {
        phone: samplePhone(takenPhones), firstName: "QA", lastName: "Pending",
        availableCoursesId: courses[0].id,
        courses: { create: { courseId: courses[0].id, courseShortCode: courses[0].shortCode } },
      },
    });
    await prisma.bannedUsers.create({
      data: { phone: samplePhone(takenPhones), type: "P", reason: "[QA] sample restricted account" },
    });
    await prisma.pendingRegistration.create({
      data: {
        phone: samplePhone(takenPhones), firstName: "QA", lastName: "NotActivated",
        courseIds: courses[0].id, step: 2, expiresAt: new Date(Date.now() + 30 * 60_000),
      },
    });
    console.log("QA seed completed with synthetic application-shaped data:");
    console.log(`  Courses: ${courses.map((course) => course.shortCode).join(", ")}`);
    console.log(`  Curricula: ${curriculumIds.length}; lessons: ${lessonIds.length}; questions: ${allCourseQuestionIds.reduce((n, ids) => n + ids.length, 0)}`);
    console.log(`  Course PDF files: ${curriculumIds.length}; free PDF: ${freeBook.id}; lesson videos: ${lessonIds.length * 2}`);
    console.log(`  Teachers: ${instructors.length}; students: ${students.length}; additional admins: ${otherAdmins.length}`);
    console.log(`  Root admin phone: ${phone}`);
    console.log("  Root admin password: the one entered at the prompt (not printed)");
    console.log("  Video URLs are SAMPLE REFERENCES, not locally hosted files. Provide GHASHAM_QA_VIDEO_IDS for real educational links.");

  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => { console.error(`QA seed failed: ${error.message}`); process.exitCode = 1; });
