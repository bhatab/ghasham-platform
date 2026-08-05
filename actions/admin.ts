"use server";

import fs from "fs/promises";
import path from "path";

import { getCurrentUser } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { getPermissionSetForUser } from "@/lib/admin";
import { Permissions } from "@/lib/permissions";

const ALLOWED_SUBJECTS = ["math", "physics", "chemistry", "biology"] as const;

type AllowedSubject = (typeof ALLOWED_SUBJECTS)[number];

export async function toggleStudentActive(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) return;

  const permissions = getPermissionSetForUser(user);
  if (!user.isAdmin && !permissions.has(Permissions.USERS_EDIT)) {
    return;
  }

  const userId = formData.get("userId")?.toString();
  const isActive = formData.get("isActive")?.toString() === "true";

  if (!userId) return;

  await prisma.user.update({
    where: { id: userId },
    data: { isActive },
  });
}

export async function updateStudentDetails(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) return;

  const permissions = getPermissionSetForUser(user);
  if (!user.isAdmin && !permissions.has(Permissions.USERS_EDIT)) {
    return;
  }

  const userId = formData.get("userId")?.toString();
  const firstName = formData.get("firstName")?.toString() ?? "";
  const lastName = formData.get("lastName")?.toString() ?? "";

  if (!userId) return;

  await prisma.user.update({
    where: { id: userId },
    data: {
      firstName: firstName || null,
      lastName: lastName || null,
    },
  });
}

export async function uploadCourseBook(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) return;

  const permissions = getPermissionSetForUser(user);
  if (
    !user.isAdmin &&
    !permissions.hasAny([Permissions.BOOKS_CREATE, Permissions.FILES_UPLOAD])
  ) {
    return;
  }

  const courseId = formData.get("courseId")?.toString();
  const title = formData.get("title")?.toString();
  const subject = formData.get("subject")?.toString() as AllowedSubject | undefined;
  const file = formData.get("file") as File | null;

  if (!courseId || !title || !subject || !file || !ALLOWED_SUBJECTS.includes(subject)) {
    return;
  }

  const safeFileName = file.name
    .replace(/[^a-zA-Z0-9\.\-_]/g, "_")
    .replace(/_+/g, "_");
  const uploadDir = path.join(process.cwd(), "public", "uploads");
  const savedFileName = `${Date.now()}-${safeFileName}`;
  const savedFilePath = path.join(uploadDir, savedFileName);
  const relativePath = `/uploads/${savedFileName}`;

  await fs.mkdir(uploadDir, { recursive: true });
  await fs.writeFile(savedFilePath, Buffer.from(await file.arrayBuffer()));

  await prisma.books.create({
    data: {
      title,
      filePath: relativePath,
      subject,
      courseId,
    },
  });
}

export async function deleteCourseBook(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) return;

  const permissions = getPermissionSetForUser(user);
  if (!user.isAdmin && !permissions.has(Permissions.BOOKS_DELETE)) {
    return;
  }

  const bookId = formData.get("bookId")?.toString();
  if (!bookId) return;

  await prisma.books.delete({
    where: { id: bookId },
  });
}
