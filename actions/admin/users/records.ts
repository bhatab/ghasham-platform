"use server";

import { getAccessCourseOptions } from "@/actions/admin/access/read";
import { getAdminActor } from "@/lib/admin";
import prisma from "@/lib/prisma";

export type StudentRecordKind = "devices" | "downloads" | "tests" | "lessons" | "xp" | "reviews" | "audit";
export type StudentRecordPage = { ok: boolean; items: Array<Record<string, unknown>>; nextCursor: string | null; error?: string };

const PAGE_SIZE = 20;
const ADMIN_AUDIT_ACTIONS = [
  "ADMIN_CREATE_STUDENT",
  "ADMIN_UPDATE_STUDENT",
  "ADMIN_UPDATE_STUDENT_AVATAR",
  "ADMIN_TOGGLE_STUDENT",
  "ADMIN_DELETE_STUDENT",
  "ADMIN_BAN_REGISTERED_STUDENT",
  "ADMIN_UNBAN_REGISTERED_STUDENT",
  "ADMIN_GRANT_ENROLLMENT",
  "ADMIN_UPDATE_ENROLLMENT",
] as const;

function iso(value: Date | null | undefined) {
  return value?.toISOString() ?? null;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export async function loadStudentRecordPage(input: {
  studentId: string;
  kind: StudentRecordKind;
  cursor?: string | null;
}): Promise<StudentRecordPage> {
  const guard = await getAdminActor({ permission: "USERS_VIEW" });
  if (!guard) return { ok: false, items: [], nextCursor: null, error: "NO_PERMISSION" };

  const contents = await getAccessCourseOptions();
  const scopedCourseIds = contents.map((item) => item.id);
  const student = await prisma.user.findFirst({
    where: {
      id: input.studentId,
      isAdmin: false,
      permissions: "0",
      ...(!guard.user.isAdmin ? { activatedCourses: { some: { courseId: { in: scopedCourseIds }, isActive: true } } } : {}),
    },
    select: { id: true },
  });
  if (!student) return { ok: false, items: [], nextCursor: null, error: "NOT_FOUND" };

  const cursor = input.cursor ? { id: input.cursor } : undefined;
  const cursorArgs: { cursor?: { id: string }; skip?: number } = cursor ? { cursor, skip: 1 } : {};

  if (input.kind === "devices") {
    const rows = await prisma.refreshToken.findMany({
      where: { userId: student.id }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: PAGE_SIZE + 1, ...cursorArgs,
      select: { id: true, deviceName: true, deviceType: true, isRevoked: true, revokedBy: true, createdAt: true, expiresAt: true },
    });
    const hasMore = rows.length > PAGE_SIZE;
    return { ok: true, items: rows.slice(0, PAGE_SIZE).map((row) => ({ ...row, createdAt: iso(row.createdAt), expiresAt: iso(row.expiresAt) })), nextCursor: hasMore ? rows[PAGE_SIZE - 1]!.id : null };
  }

  if (input.kind === "downloads") {
    const rows = await prisma.bookDownload.findMany({
      where: { userId: student.id, ...(!guard.user.isAdmin ? { book: { courseId: { in: scopedCourseIds } } } : {}) },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: PAGE_SIZE + 1, ...cursorArgs,
      select: { id: true, fileName: true, ipAddress: true, status: true, failureCode: true, createdAt: true, completedAt: true, book: { select: { title: true, course: { select: { shortCode: true } } } } },
    });
    const hasMore = rows.length > PAGE_SIZE;
    return { ok: true, items: rows.slice(0, PAGE_SIZE).map((row) => ({ id: row.id, fileName: row.fileName, ipAddress: row.ipAddress, status: row.status, failureCode: row.failureCode, createdAt: iso(row.createdAt), completedAt: iso(row.completedAt), bookTitle: row.book.title, courseCode: row.book.course.shortCode })), nextCursor: hasMore ? rows[PAGE_SIZE - 1]!.id : null };
  }

  if (input.kind === "tests") {
    const rows = await prisma.trainingTest.findMany({
      where: { userId: student.id, ...(!guard.user.isAdmin ? { courseId: { in: scopedCourseIds } } : {}) },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: PAGE_SIZE + 1, ...cursorArgs,
      select: { id: true, title: true, deliveryMode: true, status: true, questionCount: true, answeredCount: true, correctCount: true, wrongCount: true, scorePercent: true, paperCode: true, startedAt: true, lastActivityAt: true, completedAt: true, course: { select: { shortCode: true } } },
    });
    const hasMore = rows.length > PAGE_SIZE;
    return { ok: true, items: rows.slice(0, PAGE_SIZE).map((row) => ({ ...row, courseCode: row.course.shortCode, course: undefined, startedAt: iso(row.startedAt), lastActivityAt: iso(row.lastActivityAt), completedAt: iso(row.completedAt) })), nextCursor: hasMore ? rows[PAGE_SIZE - 1]!.id : null };
  }

  if (input.kind === "lessons") {
    const rows = await prisma.lessonProgress.findMany({
      where: { userId: student.id, ...(!guard.user.isAdmin ? { lesson: { section: { curriculum: { courseId: { in: scopedCourseIds } } } } } : {}) },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }], take: PAGE_SIZE + 1, ...cursorArgs,
      select: { id: true, isCompleted: true, watchedSeconds: true, updatedAt: true, lesson: { select: { title: true, section: { select: { curriculum: { select: { name: true, course: { select: { shortCode: true } } } } } } } } },
    });
    const hasMore = rows.length > PAGE_SIZE;
    return { ok: true, items: rows.slice(0, PAGE_SIZE).map((row) => ({ id: row.id, isCompleted: row.isCompleted, watchedSeconds: row.watchedSeconds, updatedAt: iso(row.updatedAt), lessonTitle: row.lesson.title, curriculumName: row.lesson.section.curriculum.name, courseCode: row.lesson.section.curriculum.course.shortCode })), nextCursor: hasMore ? rows[PAGE_SIZE - 1]!.id : null };
  }

  if (input.kind === "xp") {
    const rows = await prisma.studentXpEvent.findMany({
      where: { userId: student.id }, orderBy: [{ earnedAt: "desc" }, { id: "desc" }], take: PAGE_SIZE + 1, ...cursorArgs,
      select: { id: true, sourceType: true, xp: true, metadata: true, earnedAt: true },
    });
    const hasMore = rows.length > PAGE_SIZE;
    return { ok: true, items: rows.slice(0, PAGE_SIZE).map((row) => ({ ...row, earnedAt: iso(row.earnedAt) })), nextCursor: hasMore ? rows[PAGE_SIZE - 1]!.id : null };
  }

  if (input.kind === "reviews") {
    const rows = await prisma.reviewBox.findMany({
      where: { userId: student.id }, orderBy: [{ updatedAt: "desc" }, { id: "desc" }], take: PAGE_SIZE + 1, ...cursorArgs,
      select: { id: true, name: true, updatedAt: true, _count: { select: { items: true } } },
    });
    const hasMore = rows.length > PAGE_SIZE;
    return { ok: true, items: rows.slice(0, PAGE_SIZE).map((row) => ({ id: row.id, name: row.name, updatedAt: iso(row.updatedAt), itemCount: row._count.items })), nextCursor: hasMore ? rows[PAGE_SIZE - 1]!.id : null };
  }

  const enrollmentIds = new Set((await prisma.activatedCourses.findMany({ where: { userId: student.id }, select: { id: true } })).map((row) => row.id));
  let scanCursor = input.cursor ?? null;
  const matches: Array<Record<string, unknown>> = [];

  for (let round = 0; round < 8; round += 1) {
    const candidates = await prisma.auditLog.findMany({
      where: { action: { in: [...ADMIN_AUDIT_ACTIONS] } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 100,
      ...(scanCursor ? { cursor: { id: scanCursor }, skip: 1 } : {}),
      select: { id: true, action: true, metadata: true, createdAt: true },
    });
    if (!candidates.length) return { ok: true, items: matches, nextCursor: null };

    for (const row of candidates) {
      scanCursor = row.id;
      const metadata = asRecord(row.metadata);
      const directlyTargetsStudent = metadata.targetId === student.id;
      const targetsEnrollment = row.action === "ADMIN_UPDATE_ENROLLMENT" && typeof metadata.enrollmentId === "string" && enrollmentIds.has(metadata.enrollmentId);
      if (!directlyTargetsStudent && !targetsEnrollment) continue;
      matches.push({ id: row.id, action: row.action, metadata, createdAt: iso(row.createdAt) });
      if (matches.length >= PAGE_SIZE) return { ok: true, items: matches, nextCursor: scanCursor };
    }

    if (candidates.length < 100) return { ok: true, items: matches, nextCursor: null };
  }

  return { ok: true, items: matches, nextCursor: scanCursor };
}
