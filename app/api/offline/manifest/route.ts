import { NextResponse } from "next/server";
import { stat } from "node:fs/promises";

import { getCurrentUser } from "@/lib/auth";
import { getSelectedCourse } from "@/lib/courses";
import { getProtectedBookUrl, resolveStoredBookPath } from "@/lib/book-files";
import prisma from "@/lib/prisma";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { selectedCourse } = await getSelectedCourse(user);
  if (!selectedCourse) return NextResponse.json({ error: "NO_ACTIVE_COURSE" }, { status: 403 });

  const [curricula, questions, questionSizes, lessonVideos] = await Promise.all([
    prisma.curriculum.findMany({
      where: { courseId: selectedCourse.id, isVisible: true, hasLessons: true, hasOnlineTests: true },
      orderBy: [{ subject: "asc" }, { sortOrder: "asc" }, { name: "asc" }],
      select: {
        id: true,
        groupId: true,
        groupName: true,
        name: true,
        subject: true,
        isUnified: true,
        book: {
          where: { isVisible: true },
          select: { id: true, title: true, filePath: true, updatedAt: true },
        },
      },
    }),
    prisma.practiceQuestion.findMany({
      where: {
        isActive: true,
        lesson: { isVisibleInTests: true, section: { curriculum: { courseId: selectedCourse.id, isVisible: true, hasLessons: true, hasOnlineTests: true } } },
      },
      orderBy: [{ lesson: { sortOrder: "asc" } }, { sortOrder: "asc" }, { id: "asc" }],
      select: {
        id: true,
        updatedAt: true,
        lesson: {
          select: {
            section: {
              select: {
                curriculum: { select: { id: true, groupId: true, subject: true } },
              },
            },
          },
        },
      },
    }),
    prisma.$queryRaw<Array<{ id: string; sizeBytes: bigint | number }>>`
      SELECT pq.id AS id,
        (OCTET_LENGTH(pq.prompt) + OCTET_LENGTH(pq.optionA) + OCTET_LENGTH(pq.optionB) + OCTET_LENGTH(pq.optionC) + OCTET_LENGTH(pq.optionD)
          + COALESCE(OCTET_LENGTH(pq.imageData), 0)
          + COALESCE(OCTET_LENGTH(CAST(pq.promptContent AS CHAR)), 0)
          + COALESCE(OCTET_LENGTH(CAST(pq.optionAContent AS CHAR)), 0)
          + COALESCE(OCTET_LENGTH(CAST(pq.optionBContent AS CHAR)), 0)
          + COALESCE(OCTET_LENGTH(CAST(pq.optionCContent AS CHAR)), 0)
          + COALESCE(OCTET_LENGTH(CAST(pq.optionDContent AS CHAR)), 0)
          + COALESCE((SELECT SUM(OCTET_LENGTH(asset.data)) FROM practice_question_content_assets asset WHERE asset.questionId = pq.id), 0)) AS sizeBytes
      FROM practice_questions pq
      INNER JOIN lessons lesson ON lesson.id = pq.lessonId
      INNER JOIN curriculum_sections section ON section.id = lesson.sectionId
      INNER JOIN curricula curriculum ON curriculum.id = section.curriculumId
      WHERE curriculum.courseId = ${selectedCourse.id}
        AND curriculum.isVisible = 1 AND curriculum.hasLessons = 1 AND curriculum.hasOnlineTests = 1
        AND lesson.isVisibleInTests = 1
        AND pq.isActive = 1
    `,
    prisma.lessonVideo.findMany({
      where: {
        provider: "opencast", status: "ready", approvedAt: { not: null }, opencastEventId: { not: null }, downloadAllowed: true,
        instructor: { isActive: true },
        lesson: { isVisibleInVideos: true, section: { curriculum: { courseId: selectedCourse.id, isVisible: true, hasLessons: true, hasExplanations: true } } },
      },
      orderBy: [{ lesson: { section: { curriculum: { subject: "asc" } } } }, { lesson: { section: { sortOrder: "asc" } } }, { lesson: { sortOrder: "asc" } }, { createdAt: "asc" }],
      select: {
        id: true, durationSeconds: true, updatedAt: true,
        instructor: { select: { id: true, name: true } },
        lesson: {
          select: {
            id: true,
            title: true,
            section: {
              select: {
                id: true,
                title: true,
                curriculum: { select: { id: true, name: true, groupName: true, subject: true } },
              },
            },
          },
        },
      },
    }),
  ]);
  const sizeByQuestionId = new Map(questionSizes.map((item) => [item.id, Number(item.sizeBytes)] as const));

  const sectionMap = new Map<string, {
    key: string;
    subject: string;
    groupId: string;
    title: string;
    curriculumIds: string[];
    questionVersions: Array<{ id: string; version: string; sizeBytes: number }>;
  }>();
  for (const curriculum of curricula) {
    const key = `${curriculum.subject}|${curriculum.groupId}`;
    const section = sectionMap.get(key) ?? {
      key,
      subject: curriculum.subject,
      groupId: curriculum.groupId,
      title: curriculum.groupName?.trim() || curriculum.name,
      curriculumIds: [],
      questionVersions: [],
    };
    section.curriculumIds.push(curriculum.id);
    sectionMap.set(key, section);
  }
  for (const question of questions) {
    const curriculum = question.lesson.section.curriculum;
    const section = sectionMap.get(`${curriculum.subject}|${curriculum.groupId}`);
    if (section) section.questionVersions.push({ id: question.id, version: question.updatedAt.toISOString(), sizeBytes: sizeByQuestionId.get(question.id) ?? 0 });
  }

  const uniqueBooks = new Map(curricula.flatMap((curriculum) => curriculum.book ? [[curriculum.book.id, { book: curriculum.book, subject: curriculum.subject }] as const] : []));
  const books = await Promise.all(Array.from(uniqueBooks.values()).map(async ({ book, subject }) => {
    const storedPath = resolveStoredBookPath(book.id, book.filePath);
    let sizeBytes: number | null = null;
    if (storedPath) {
      try { sizeBytes = (await stat(storedPath)).size; } catch { sizeBytes = null; }
    }
    return {
      id: book.id,
      title: book.title,
      subject,
      version: book.updatedAt.toISOString(),
      sizeBytes,
      downloadUrl: getProtectedBookUrl(book),
    };
  }));

  return NextResponse.json({
    course: { id: selectedCourse.id, title: selectedCourse.shortCode },
    books,
    sections: Array.from(sectionMap.values()).map((section) => ({
      ...section,
      questionVersions: section.questionVersions.sort((a, b) => a.id.localeCompare(b.id)),
      estimatedBytes: section.questionVersions.reduce((sum, question) => sum + question.sizeBytes, 0),
    })),
    videos: {
      enabled: true,
      items: lessonVideos.map((video) => ({
        id: video.id,
        videoId: video.id,
        mediaVideoId: video.id,
        courseId: selectedCourse.id,
        version: video.updatedAt.toISOString(),
        title: `${video.lesson.title} · ${video.instructor.name}`,
        instructorId: video.instructor.id,
        instructorName: video.instructor.name,
        subject: video.lesson.section.curriculum.subject,
        curriculumId: video.lesson.section.curriculum.id,
        curriculumTitle: video.lesson.section.curriculum.groupName?.trim() || video.lesson.section.curriculum.name,
        sectionId: video.lesson.section.id,
        sectionTitle: video.lesson.section.title,
        lessonId: video.lesson.id,
        lessonTitle: video.lesson.title,
        durationSeconds: video.durationSeconds,
        estimatedBytes: video.durationSeconds ? Math.ceil(video.durationSeconds * 250_000) : null,
        playbackUrl: `/api/media/lesson-videos/${encodeURIComponent(video.id)}/playback`,
      })),
    },
  }, { headers: { "Cache-Control": "private, no-store" } });
}
