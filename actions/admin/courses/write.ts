"use server";

import fs from "fs/promises";
import path from "path";
import { randomUUID } from "crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getAdminActor, getAdminCourseActor } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { resolveStoredBookPath } from "@/lib/book-files";
import { logEvent } from "@/lib/logger";
import { notifySupervisorBots } from "@/lib/authentica";
import { getStoreProductTitle } from "@/lib/store-product-title";

export type CourseActionResult = { ok: boolean; error?: string };

function parseDate(value: string | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function validDateRange(start: Date, end: Date): boolean {
  return end.getTime() >= start.getTime();
}

const MAX_EXAM_WINDOW_DAYS = 10;
const DAY_MS = 86_400_000;

function validExamWindow(start: Date | null, end: Date | null): start is Date {
  if (!start || !end) return false;
  const difference = end.getTime() - start.getTime();
  return difference >= 0 && difference <= (MAX_EXAM_WINDOW_DAYS - 1) * DAY_MS;
}

function shortCodeFromForm(formData: FormData): string | null {
  const examType = String(formData.get("examType") ?? "").toUpperCase();
  const scheduleType = String(formData.get("scheduleType") ?? "").toUpperCase();
  const year = String(formData.get("year") ?? "").trim();
  if (
    !/^[EA]$/.test(examType) ||
    !/^[EN]$/.test(scheduleType) ||
    !/^\d{4}$/.test(year)
  )
    return null;
  return `${examType}${scheduleType}${year}`;
}

async function migrateStudents(sourceIds: string[], targetId: string) {
  const enrollments = await prisma.activatedCourses.findMany({
    where: {
      courseId: { in: sourceIds },
      user: { isAdmin: false, permissions: "0" },
    },
    select: { userId: true, isActive: true },
  });
  const unique = new Map<string, boolean>();
  for (const enrollment of enrollments)
    unique.set(
      enrollment.userId,
      (unique.get(enrollment.userId) ?? false) || enrollment.isActive,
    );
  if (unique.size === 0) return 0;
  const result = await prisma.activatedCourses.createMany({
    data: [...unique].map(([userId, isActive]) => ({
      userId,
      courseId: targetId,
      isActive,
      migratedFrom: sourceIds.join(",").slice(0, 190),
    })),
    skipDuplicates: true,
  });
  return result.count;
}

type CourseStructureMigration = {
  migratedCurricula: number;
  lessonMap: Map<string, string>;
};

async function migrateCourseStructure(
  sourceIds: string[],
  targetId: string,
  bookSourceIds: Set<string>,
): Promise<CourseStructureMigration> {
  const sourceCurricula = await prisma.curriculum.findMany({
    where: { courseId: { in: sourceIds } },
    orderBy: [
      { courseId: "asc" },
      { sortOrder: "asc" },
      { subject: "asc" },
      { createdAt: "asc" },
    ],
    select: {
      id: true,
      courseId: true,
      groupId: true,
      groupName: true,
      name: true,
      subject: true,
      isUnified: true,
      hasLessons: true,
      hasExplanations: true,
      hasBooks: true,
      hasOnlineTests: true,
      isVisible: true,
      bookVisible: true,
      sortOrder: true,
      bookSortOrder: true,
      lessonsSourceId: true,
      sections: {
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        select: {
          id: true,
          title: true,
          sortOrder: true,
          lessons: {
            orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
            select: { id: true, title: true, sortOrder: true },
          },
        },
      },
      book: {
        select: {
          id: true,
          filePath: true,
          metadataTemplateVersion: true,
          metadataOffset: true,
          metadataSlotSize: true,
        },
      },
    },
  });
  if (!sourceCurricula.length)
    return { migratedCurricula: 0, lessonMap: new Map() };

  const privateDirectory = path.join(process.cwd(), "storage", "books");
  await fs.mkdir(privateDirectory, { recursive: true });
  const groupMap = new Map<string, string>();
  const curriculumMap = new Map<string, string>();
  const lessonMap = new Map<string, string>();
  const targetBySubjectName = new Map<string, string>();
  let migratedCurricula = 0;

  for (const source of sourceCurricula) {
    const duplicateKey = `${source.subject}:${source.name.trim().toLocaleLowerCase()}`;
    const alreadyMapped = targetBySubjectName.get(duplicateKey);
    if (alreadyMapped) {
      curriculumMap.set(source.id, alreadyMapped);
      continue;
    }

    const existing = await prisma.curriculum.findFirst({
      where: { courseId: targetId, subject: source.subject, name: source.name },
      select: { id: true },
    });
    if (existing) {
      curriculumMap.set(source.id, existing.id);
      targetBySubjectName.set(duplicateKey, existing.id);
      continue;
    }

    const sourceGroupKey = `${source.courseId}:${source.groupId}`;
    let targetGroupId = groupMap.get(sourceGroupKey);
    if (!targetGroupId) {
      targetGroupId = randomUUID();
      groupMap.set(sourceGroupKey, targetGroupId);
    }

    const created = await prisma.curriculum.create({
      data: {
        courseId: targetId,
        groupId: targetGroupId,
        groupName: source.groupName ?? source.name,
        name: source.name,
        subject: source.subject,
        isUnified: source.isUnified,
        hasLessons: source.hasLessons,
        hasExplanations: source.hasExplanations,
        hasBooks: source.hasBooks,
        hasOnlineTests: source.hasOnlineTests,
        isVisible: source.isVisible,
        bookVisible: source.bookVisible,
        sortOrder: source.sortOrder,
        bookSortOrder: source.bookSortOrder,
      },
      select: { id: true },
    });
    curriculumMap.set(source.id, created.id);
    targetBySubjectName.set(duplicateKey, created.id);
    migratedCurricula += 1;
  }

  const copiedSectionsFor = new Set<string>();
  for (const source of sourceCurricula) {
    const targetCurriculumId = curriculumMap.get(source.id);
    if (
      !targetCurriculumId ||
      source.lessonsSourceId ||
      copiedSectionsFor.has(targetCurriculumId)
    )
      continue;
    copiedSectionsFor.add(targetCurriculumId);

    const existingSections = await prisma.curriculumSection.findMany({
      where: { curriculumId: targetCurriculumId },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        title: true,
        sortOrder: true,
        lessons: { select: { id: true, title: true, sortOrder: true } },
      },
    });
    const hasExistingStructure = existingSections.length > 0;

    for (const section of source.sections) {
      let targetSection = existingSections.find(
        (candidate) =>
          candidate.title === section.title &&
          candidate.sortOrder === section.sortOrder,
      );
      if (!targetSection && !hasExistingStructure) {
        targetSection = await prisma.curriculumSection.create({
          data: {
            curriculumId: targetCurriculumId,
            title: section.title,
            sortOrder: section.sortOrder,
          },
          select: {
            id: true,
            title: true,
            sortOrder: true,
            lessons: { select: { id: true, title: true, sortOrder: true } },
          },
        });
      }
      if (!targetSection) continue;

      for (const lesson of section.lessons) {
        let targetLesson = targetSection.lessons.find(
          (candidate) =>
            candidate.title === lesson.title &&
            candidate.sortOrder === lesson.sortOrder,
        );
        if (!targetLesson && !hasExistingStructure) {
          targetLesson = await prisma.lesson.create({
            data: {
              sectionId: targetSection.id,
              title: lesson.title,
              sortOrder: lesson.sortOrder,
            },
            select: { id: true, title: true, sortOrder: true },
          });
        }
        if (targetLesson) lessonMap.set(lesson.id, targetLesson.id);
      }
    }
  }

  for (const source of sourceCurricula) {
    if (!source.lessonsSourceId) continue;
    const targetCurriculumId = curriculumMap.get(source.id);
    const targetSourceId = curriculumMap.get(source.lessonsSourceId);
    if (
      targetCurriculumId &&
      targetSourceId &&
      targetCurriculumId !== targetSourceId
    ) {
      await prisma.curriculum.update({
        where: { id: targetCurriculumId },
        data: { lessonsSourceId: targetSourceId },
      });
    }
  }

  const createdBookFor = new Set<string>();
  for (const source of sourceCurricula) {
    if (!bookSourceIds.has(source.courseId)) continue;
    const targetCurriculumId = curriculumMap.get(source.id);
    if (!targetCurriculumId || createdBookFor.has(targetCurriculumId)) continue;
    createdBookFor.add(targetCurriculumId);
    const exists = await prisma.books.findUnique({
      where: { curriculumId: targetCurriculumId },
      select: { id: true },
    });
    if (exists) continue;

    const sourceBook = source.book ?? null;
    const newBookId = randomUUID();
    let nextFilePath: string | null = null;
    let tracking = {
      metadataTemplateVersion: 0,
      metadataOffset: null as number | null,
      metadataSlotSize: 1024,
    };

    if (sourceBook?.filePath) {
      const sourcePath = resolveStoredBookPath(
        sourceBook.id,
        sourceBook.filePath,
      );
      let sourceName =
        sourceBook.filePath.split("/").at(-1) ?? `${source.name}.pdf`;
      try {
        sourceName = decodeURIComponent(sourceName);
      } catch {
        /* keep raw */
      }
      const extension = path.extname(sourceName).toLowerCase();
      if (sourcePath && extension === ".pdf") {
        const destination = path.join(privateDirectory, `${newBookId}.pdf`);
        try {
          await fs.copyFile(sourcePath, destination);
          nextFilePath = `/api/files/books/${newBookId}/${encodeURIComponent(sourceName)}`;
          tracking = {
            metadataTemplateVersion: sourceBook.metadataTemplateVersion,
            metadataOffset: sourceBook.metadataOffset,
            metadataSlotSize: sourceBook.metadataSlotSize,
          };
        } catch {
          await fs.unlink(destination).catch(() => undefined);
        }
      }
    }

    await prisma.books.create({
      data: {
        id: newBookId,
        title: source.name,
        filePath: nextFilePath,
        subject: source.subject,
        isVisible: source.hasBooks && source.bookVisible,
        sortOrder: source.bookSortOrder,
        courseId: targetId,
        curriculumId: targetCurriculumId,
        ...tracking,
      },
    });
  }

  return { migratedCurricula, lessonMap };
}

async function migratePracticeQuestions(
  sourceIds: string[],
  lessonMap: Map<string, string>,
) {
  if (!sourceIds.length || lessonMap.size === 0)
    return { count: 0, questionMap: new Map<string, string>() };
  const sourceQuestions = await prisma.practiceQuestion.findMany({
    where: { lesson: { section: { curriculum: { courseId: { in: sourceIds } } } } },
    orderBy: [{ lessonId: "asc" }, { sortOrder: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      lessonId: true,
      prompt: true,
      optionA: true,
      optionB: true,
      optionC: true,
      optionD: true,
      correctOption: true,
      imageData: true,
      imageMimeType: true,
      imageFileName: true,
      difficulty: true,
      isActive: true,
      sortOrder: true,
    },
    take: 20_000,
  });
  const questionMap = new Map<string, string>();
  let count = 0;
  for (const question of sourceQuestions) {
    const targetLessonId = lessonMap.get(question.lessonId);
    if (!targetLessonId) continue;
    const created = await prisma.practiceQuestion.create({
      data: {
        lessonId: targetLessonId,
        versionGroupId: randomUUID(),
        versionNumber: 1,
        prompt: question.prompt,
        optionA: question.optionA,
        optionB: question.optionB,
        optionC: question.optionC,
        optionD: question.optionD,
        correctOption: question.correctOption,
        imageData: question.imageData,
        imageMimeType: question.imageMimeType,
        imageFileName: question.imageFileName,
        difficulty: question.difficulty,
        isActive: question.isActive,
        sortOrder: question.sortOrder,
      },
      select: { id: true },
    });
    questionMap.set(question.id, created.id);
    count += 1;
  }
  return { count, questionMap };
}

async function migrateExplanations(
  sourceIds: string[],
  targetId: string,
  lessonMap: Map<string, string>,
  questionMap: Map<string, string>,
) {
  if (!sourceIds.length) return 0;
  const instructors = await prisma.instructor.findMany({
    where: { courseId: { in: sourceIds } },
    select: {
      id: true,
      name: true,
      subject: true,
      isActive: true,
      sortOrder: true,
    },
    take: 2_000,
  });
  const instructorMap = new Map<string, string>();
  for (const instructor of instructors) {
    const existing = await prisma.instructor.findFirst({
      where: { courseId: targetId, name: instructor.name },
      select: { id: true },
    });
    const targetInstructor =
      existing ??
      (await prisma.instructor.create({
        data: {
          courseId: targetId,
          name: instructor.name,
          subject: instructor.subject,
          isActive: instructor.isActive,
          sortOrder: instructor.sortOrder,
        },
        select: { id: true },
      }));
    instructorMap.set(instructor.id, targetInstructor.id);
  }

  let count = 0;
  const lessonVideoMap = new Map<string, string>();
  const lessonVideos = await prisma.lessonVideo.findMany({
    where: {
      provider: "opencast",
      lesson: { section: { curriculum: { courseId: { in: sourceIds } } } },
    },
    select: {
      id: true,
      lessonId: true,
      instructorId: true,
      provider: true,
      opencastEventId: true,
      streamingFlavor: true,
      durationSeconds: true,
      status: true,
      processedAt: true,
      approvedAt: true,
      downloadAllowed: true,
      isDefault: true,
      sortOrder: true,
    },
    take: 20_000,
  });
  for (const video of lessonVideos) {
    const lessonId = lessonMap.get(video.lessonId);
    const instructorId = instructorMap.get(video.instructorId);
    if (!lessonId || !instructorId) continue;
    const targetVideo = await prisma.lessonVideo.upsert({
      where: { lessonId_instructorId: { lessonId, instructorId } },
      create: {
        lessonId,
        instructorId,
        provider: video.provider,
        opencastEventId: video.opencastEventId,
        streamingFlavor: video.streamingFlavor,
        durationSeconds: video.durationSeconds,
        status: video.status,
        processedAt: video.processedAt,
        approvedAt: video.approvedAt,
        downloadAllowed: video.downloadAllowed,
        isDefault: video.isDefault,
        sortOrder: video.sortOrder,
      },
      update: {
        provider: video.provider,
        opencastEventId: video.opencastEventId,
        streamingFlavor: video.streamingFlavor,
        durationSeconds: video.durationSeconds,
        status: video.status,
        processedAt: video.processedAt,
        approvedAt: video.approvedAt,
        downloadAllowed: video.downloadAllowed,
        isDefault: video.isDefault,
        sortOrder: video.sortOrder,
      },
      select: { id: true },
    });
    lessonVideoMap.set(video.id, targetVideo.id);
    count += 1;
  }

  if (questionMap.size > 0) {
    const questionVideos =
      await prisma.practiceQuestionExplanationVideo.findMany({
        where: {
          lessonVideoId: { not: null },
          lessonVideo: { is: { provider: "opencast" } },
          question: {
            lesson: {
              section: { curriculum: { courseId: { in: sourceIds } } },
            },
          },
        },
        select: {
          questionId: true,
          instructorId: true,
          lessonVideoId: true,
          startSeconds: true,
          endSeconds: true,
          isDefault: true,
          sortOrder: true,
        },
        take: 20_000,
      });
    for (const video of questionVideos) {
      const questionId = questionMap.get(video.questionId);
      const instructorId = instructorMap.get(video.instructorId);
      if (!questionId || !instructorId) continue;
      await prisma.practiceQuestionExplanationVideo.upsert({
        where: { questionId_instructorId: { questionId, instructorId } },
        create: {
          questionId,
          instructorId,
          lessonVideoId: video.lessonVideoId ? lessonVideoMap.get(video.lessonVideoId) ?? null : null,
          startSeconds: video.startSeconds,
          endSeconds: video.endSeconds,
          isDefault: video.isDefault,
          sortOrder: video.sortOrder,
        },
        update: {
          lessonVideoId: video.lessonVideoId ? lessonVideoMap.get(video.lessonVideoId) ?? null : null,
          startSeconds: video.startSeconds,
          endSeconds: video.endSeconds,
          isDefault: video.isDefault,
          sortOrder: video.sortOrder,
        },
      });
      count += 1;
    }
  }

  return count;
}

/**
 * Creates a new course.
 * Requires COURSES_CREATE.
 */
export async function createCourse(formData: FormData): Promise<void> {
  const guard = await getAdminActor({ permission: "COURSES_CREATE" });
  if (!guard) return;

  const shortCode = shortCodeFromForm(formData);
  const startingDate = parseDate(formData.get("startingDate")?.toString());
  const endingDate = parseDate(formData.get("endingDate")?.toString());
  const isActive = formData.get("isActive") === "true";
  if (!shortCode || !/^[EA][EN]\d{4}$/.test(shortCode)) return;

  const start = startingDate ?? new Date();
  const defaultEnd = new Date(start);
  defaultEnd.setFullYear(defaultEnd.getFullYear() + 1);
  const end = endingDate ?? defaultEnd;
  if (!validDateRange(start, end)) return;

  const existing = await prisma.availableCourses.findUnique({
    where: { shortCode },
    select: { id: true },
  });
  if (existing) return;

  const created = await prisma.availableCourses.create({
    data: {
      shortCode,
      startingDate: start,
      endingDate: end,
      isActive,
    },
  });
  await notifySupervisorBots(
    `📚 <b>تمت إضافة دورة جديدة</b>\n\nالكود: <b>${created.shortCode}</b>\nالحالة: ${created.isActive ? "نشطة" : "غير نشطة"}`,
  );

  const legacySourceIds = [
    ...new Set(
      formData.getAll("migrateFromCourseIds").map(String).filter(Boolean),
    ),
  ].slice(0, 20);
  const legacyScopes = new Set(formData.getAll("migrationScopes").map(String));
  const requestedStructureSourceIds = [
    ...new Set(
      [
        ...formData.getAll("migrationStructureFromCourseIds").map(String),
        ...(legacyScopes.has("structure") ? legacySourceIds : []),
      ].filter(Boolean),
    ),
  ].slice(0, 20);
  const requestedBookSourceIds = [
    ...new Set(
      [
        ...formData.getAll("migrationBooksFromCourseIds").map(String),
        ...(legacyScopes.has("books") ? legacySourceIds : []),
      ].filter(Boolean),
    ),
  ].slice(0, 20);
  const requestedQuestionSourceIds = [
    ...new Set(
      [
        ...formData.getAll("migrationQuestionsFromCourseIds").map(String),
        ...(legacyScopes.has("questions") ? legacySourceIds : []),
      ].filter(Boolean),
    ),
  ].slice(0, 20);
  const requestedExplanationSourceIds = [
    ...new Set(
      [
        ...formData.getAll("migrationExplanationsFromCourseIds").map(String),
        ...(legacyScopes.has("explanations") ? legacySourceIds : []),
      ].filter(Boolean),
    ),
  ].slice(0, 20);
  const requestedStudentSourceIds = [
    ...new Set(
      [
        ...formData.getAll("migrationStudentsFromCourseIds").map(String),
        ...(legacyScopes.has("students") ? legacySourceIds : []),
      ].filter(Boolean),
    ),
  ].slice(0, 20);
  const sourceIds = [
    ...new Set([
      ...requestedStructureSourceIds,
      ...requestedBookSourceIds,
      ...requestedQuestionSourceIds,
      ...requestedExplanationSourceIds,
      ...requestedStudentSourceIds,
    ]),
  ].slice(0, 20);
  const validSources = sourceIds.length
    ? await prisma.availableCourses.findMany({
        where: {
          id: { in: sourceIds },
          ...(guard.user.isAdmin
            ? {}
            : {
                activatedCourses: {
                  some: { userId: guard.user.id, isActive: true },
                },
              }),
        },
        select: { id: true },
      })
    : [];
  const validSourceIds = new Set(validSources.map((source) => source.id));
  const structureSourceIds = requestedStructureSourceIds.filter((id) =>
    validSourceIds.has(id),
  );
  const bookSourceIds = requestedBookSourceIds.filter((id) =>
    validSourceIds.has(id),
  );
  const questionSourceIds = requestedQuestionSourceIds.filter((id) =>
    validSourceIds.has(id),
  );
  const explanationSourceIds = requestedExplanationSourceIds.filter((id) =>
    validSourceIds.has(id),
  );
  const studentSourceIds = requestedStudentSourceIds.filter((id) =>
    validSourceIds.has(id),
  );
  const dependencySourceIds = [
    ...new Set([
      ...structureSourceIds,
      ...bookSourceIds,
      ...questionSourceIds,
      ...explanationSourceIds,
    ]),
  ];

  let migratedCurricula = 0;
  let migratedQuestions = 0;
  let migratedExplanations = 0;
  let migratedStudents = 0;
  if (dependencySourceIds.length > 0) {
    const structureMigration = await migrateCourseStructure(
      dependencySourceIds,
      created.id,
      new Set(
        guard.permissions.canAny(["BOOKS_CREATE", "FILES_UPLOAD"])
          ? bookSourceIds
          : [],
      ),
    );
    migratedCurricula = structureMigration.migratedCurricula;
    const questionMigration = await migratePracticeQuestions(
      questionSourceIds,
      structureMigration.lessonMap,
    );
    migratedQuestions = questionMigration.count;
    migratedExplanations = await migrateExplanations(
      explanationSourceIds,
      created.id,
      structureMigration.lessonMap,
      questionMigration.questionMap,
    );
  }
  if (
    studentSourceIds.length > 0 &&
    guard.permissions.can("ENROLLMENTS_EDIT")
  ) {
    migratedStudents = await migrateStudents(studentSourceIds, created.id);
  }

  if (!guard.user.isAdmin) {
    await prisma.activatedCourses.upsert({
      where: {
        userId_courseId: { userId: guard.user.id, courseId: created.id },
      },
      create: { userId: guard.user.id, courseId: created.id, isActive: true },
      update: { isActive: true, activatedAt: new Date() },
    });
  }

  await logEvent("ADMIN_CREATE_COURSE", {
    actorId: guard.user.id,
    shortCode,
    sourceIds,
    structureSourceIds,
    bookSourceIds,
    questionSourceIds,
    explanationSourceIds,
    studentSourceIds,
    migratedCurricula,
    migratedQuestions,
    migratedExplanations,
    migratedStudents,
  });

  revalidatePath("/admin/courses");
  revalidatePath("/admin/content");
  revalidatePath("/admin");
  revalidatePath("/my-content");
  revalidatePath("/books");
  revalidatePath("/profile");
  revalidatePath("/onboarding");
  redirect(`/admin/courses/${created.id}/settings`);
}

/**
 * Edits a course's short code, dates, and activation state. Its display name
 * is always derived from the validated short code.
 * Requires COURSES_EDIT.
 */
export async function updateCourse(formData: FormData): Promise<void> {
  const courseId = formData.get("courseId")?.toString();
  if (!courseId) return;
  const guard = await getAdminCourseActor(courseId, {
    permission: "COURSES_EDIT",
  });
  if (!guard) return;
  const shortCode = shortCodeFromForm(formData);
  const startingDate = parseDate(formData.get("startingDate")?.toString());
  const endingDate = parseDate(formData.get("endingDate")?.toString());
  const examScheduleIsApproximate =
    formData.get("examScheduleIsApproximate") === "true";
  const periodOneApproxExamDate = parseDate(
    formData.get("periodOneApproxExamDate")?.toString(),
  );
  const periodTwoApproxExamDate = parseDate(
    formData.get("periodTwoApproxExamDate")?.toString(),
  );
  const periodOneExamWindowStart = parseDate(
    formData.get("periodOneExamWindowStart")?.toString(),
  );
  const periodOneExamWindowEnd = parseDate(
    formData.get("periodOneExamWindowEnd")?.toString(),
  );
  const periodTwoExamWindowStart = parseDate(
    formData.get("periodTwoExamWindowStart")?.toString(),
  );
  const periodTwoExamWindowEnd = parseDate(
    formData.get("periodTwoExamWindowEnd")?.toString(),
  );
  const isActive = formData.get("isActive") === "true";
  const hasQuickGroupSetting = formData.has("quickTestCurriculumGroupId");
  const hasMockGroupSetting = formData.has("mockTestCurriculumGroupId");
  const requestedQuickGroupId = String(
    formData.get("quickTestCurriculumGroupId") ?? "",
  )
    .trim()
    .slice(0, 64);
  const requestedMockGroupId = String(
    formData.get("mockTestCurriculumGroupId") ?? "",
  )
    .trim()
    .slice(0, 64);

  if (!shortCode || !/^[EA][EN]\d{4}$/.test(shortCode)) return;
  if (startingDate && endingDate && !validDateRange(startingDate, endingDate))
    return;
  if (!examScheduleIsApproximate) {
    if (!validExamWindow(periodOneExamWindowStart, periodOneExamWindowEnd))
      return;
    if (!validExamWindow(periodTwoExamWindowStart, periodTwoExamWindowEnd))
      return;
  }

  const existing = await prisma.availableCourses.findUnique({
    where: { id: courseId },
    select: {
      id: true,
      shortCode: true,
      quickTestCurriculumGroupId: true,
      mockTestCurriculumGroupId: true,
    },
  });
  if (!existing) return;

  let quickTestCurriculumGroupId: string | null =
    existing.quickTestCurriculumGroupId;
  if (hasQuickGroupSetting) {
    quickTestCurriculumGroupId = null;
    if (requestedQuickGroupId) {
      const member = await prisma.curriculum.findFirst({
        where: {
          courseId,
          groupId: requestedQuickGroupId,
          hasLessons: true,
          hasOnlineTests: true,
        },
        select: { id: true },
      });
      if (!member) return;
      quickTestCurriculumGroupId = requestedQuickGroupId;
    }
  }

  let mockTestCurriculumGroupId: string | null =
    existing.mockTestCurriculumGroupId;
  if (hasMockGroupSetting) {
    mockTestCurriculumGroupId = null;
    if (requestedMockGroupId) {
      const members = await prisma.curriculum.findMany({
        where: {
          courseId,
          groupId: requestedMockGroupId,
          hasLessons: true,
          hasOnlineTests: true,
        },
        select: { subject: true },
      });
      const subjects = new Set(members.map((member) => String(member.subject)));
      if (
        !["math", "physics", "chemistry", "biology"].every((subject) =>
          subjects.has(subject),
        )
      )
        return;
      mockTestCurriculumGroupId = requestedMockGroupId;
    }
  }

  if (shortCode !== existing.shortCode) {
    const duplicate = await prisma.availableCourses.findUnique({
      where: { shortCode },
      select: { id: true },
    });
    if (duplicate) return;
  }

  await prisma.$transaction(async (tx) => {
  await tx.availableCourses.update({
    where: { id: courseId },
    data: {
      shortCode,
      ...(startingDate ? { startingDate } : {}),
      ...(endingDate ? { endingDate } : {}),
      examScheduleIsApproximate,
      periodOneApproxExamDate,
      periodOneExamWindowStart,
      periodOneExamWindowEnd,
      periodTwoApproxExamDate,
      periodTwoExamWindowStart,
      periodTwoExamWindowEnd,
      // Keep the legacy flags synchronized for any older code path.
      periodOneDateSelectionOpen: !examScheduleIsApproximate,
      periodTwoDateSelectionOpen: !examScheduleIsApproximate,
      quickTestCurriculumGroupId,
      mockTestCurriculumGroupId,
      isActive,
    },
  });
  if (shortCode !== existing.shortCode) {
    const title = getStoreProductTitle(shortCode);
    if (title) await tx.storeProduct.updateMany({ where: { courseId }, data: { titleAr: title, titleEn: title } });
  }
  });

  if (
    !examScheduleIsApproximate &&
    periodOneExamWindowStart &&
    periodOneExamWindowEnd &&
    periodTwoExamWindowStart &&
    periodTwoExamWindowEnd
  ) {
    await Promise.all([
      prisma.activatedCourses.updateMany({
        where: {
          courseId,
          OR: [
            { periodOneExamDate: { lt: periodOneExamWindowStart } },
            { periodOneExamDate: { gt: periodOneExamWindowEnd } },
          ],
        },
        data: { periodOneExamDate: null },
      }),
      prisma.activatedCourses.updateMany({
        where: {
          courseId,
          OR: [
            { periodTwoExamDate: { lt: periodTwoExamWindowStart } },
            { periodTwoExamDate: { gt: periodTwoExamWindowEnd } },
          ],
        },
        data: { periodTwoExamDate: null },
      }),
    ]);
  }

  await logEvent("ADMIN_UPDATE_COURSE", {
    actorId: guard.user.id,
    courseId,
    shortCode,
  });

  revalidatePath("/admin/courses");
  revalidatePath("/admin/content");
  revalidatePath("/admin/store/products");
  revalidatePath(`/admin/store/products/${courseId}`);
  revalidatePath("/store");
  revalidatePath(`/admin/courses/${courseId}`);
  revalidatePath("/admin");
  revalidatePath("/my-content");
  revalidatePath("/books");
  revalidatePath("/profile");
  revalidatePath("/onboarding");
}

/** Updates quick/mock curriculum sources from the question-bank management page. */
export async function updateCourseTestBankSettings(
  formData: FormData,
): Promise<void> {
  const courseId = String(formData.get("courseId") ?? "");
  if (!courseId) return;
  const guard = await getAdminCourseActor(courseId, {
    permission: "COURSES_EDIT",
  });
  if (!guard) return;
  const requestedQuickGroupId = String(
    formData.get("quickTestCurriculumGroupId") ?? "",
  )
    .trim()
    .slice(0, 64);
  const requestedMockGroupId = String(
    formData.get("mockTestCurriculumGroupId") ?? "",
  )
    .trim()
    .slice(0, 64);

  let quickTestCurriculumGroupId: string | null = null;
  if (requestedQuickGroupId) {
    const member = await prisma.curriculum.findFirst({
      where: {
        courseId,
        groupId: requestedQuickGroupId,
        hasLessons: true,
        hasOnlineTests: true,
      },
      select: { id: true },
    });
    if (!member) return;
    quickTestCurriculumGroupId = requestedQuickGroupId;
  }

  let mockTestCurriculumGroupId: string | null = null;
  if (requestedMockGroupId) {
    const members = await prisma.curriculum.findMany({
      where: {
        courseId,
        groupId: requestedMockGroupId,
        hasLessons: true,
        hasOnlineTests: true,
      },
      select: { subject: true },
    });
    const subjects = new Set(members.map((member) => String(member.subject)));
    if (
      !["math", "physics", "chemistry", "biology"].every((subject) =>
        subjects.has(subject),
      )
    )
      return;
    mockTestCurriculumGroupId = requestedMockGroupId;
  }

  await prisma.availableCourses.update({
    where: { id: courseId },
    data: { quickTestCurriculumGroupId, mockTestCurriculumGroupId },
  });
  await logEvent("ADMIN_UPDATE_TEST_BANK_SETTINGS", {
    actorId: guard.user.id,
    courseId,
    quickTestCurriculumGroupId,
    mockTestCurriculumGroupId,
  });
  revalidatePath(`/admin/courses/${courseId}/test-bank`);
  revalidatePath(`/admin/courses/${courseId}/settings`);
}

/**
 * Deletes a course and cascades its books/activations.
 * Requires COURSES_DELETE.
 */
export async function deleteCourse(formData: FormData): Promise<void> {
  const courseId = formData.get("courseId")?.toString();
  if (!courseId) return;
  const guard = await getAdminCourseActor(courseId, {
    permission: "COURSES_DELETE",
  });
  if (!guard) return;

  const existing = await prisma.availableCourses.findUnique({
    where: { id: courseId },
    select: {
      id: true,
      shortCode: true,
      books: { select: { id: true, filePath: true } },
    },
  });
  if (!existing) return;
  if (String(formData.get("confirmation") ?? "") !== "DELETE") return;

  await prisma.availableCourses.delete({ where: { id: courseId } });

  await Promise.allSettled(
    existing.books.map((book) => {
      const storedPath = resolveStoredBookPath(book.id, book.filePath);
      return storedPath ? fs.unlink(storedPath) : Promise.resolve();
    }),
  );

  await logEvent("ADMIN_DELETE_COURSE", {
    actorId: guard.user.id,
    courseId,
  });

  revalidatePath("/admin/courses");
  revalidatePath("/admin/content");
  revalidatePath("/admin");
  revalidatePath("/my-content");
  revalidatePath("/books");
}
