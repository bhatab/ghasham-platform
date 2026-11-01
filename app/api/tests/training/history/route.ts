import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { getSelectedCourse } from "@/lib/courses";
import prisma from "@/lib/prisma";
import { apiError } from "@/lib/http/api";
import { finalizeExpiredTrainingTests, normalizeSubjectKeys } from "@/lib/training-tests";
import type { TestPrepSubjectKey } from "@/features/test-prep/model/content-contract";

const SUBJECTS = new Set<TestPrepSubjectKey>(["math", "physics", "chemistry", "biology"]);
const SUBJECT_LABELS: Record<TestPrepSubjectKey, string> = {
  math: "الرياضيات math",
  physics: "الفيزياء physics",
  chemistry: "الكيمياء chemistry",
  biology: "الأحياء biology",
};


export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return apiError("UNAUTHORIZED", 401);

  const { selectedCourse } = await getSelectedCourse(user);
  await finalizeExpiredTrainingTests(user.id, selectedCourse?.id ?? null);

  const params = request.nextUrl.searchParams;
  const isMock = params.get("mode") === "mock";
  const status = params.get("status");
  const delivery = params.get("delivery");
  const subjectRaw = params.get("subject");
  const subject = subjectRaw && SUBJECTS.has(subjectRaw as TestPrepSubjectKey) ? subjectRaw as TestPrepSubjectKey : null;
  const sort = params.get("sort") === "oldest" || params.get("sort") === "score" ? params.get("sort")! : "newest";
  const search = (params.get("search") ?? "").trim().slice(0, 120).toLocaleLowerCase("ar");
  const offset = Math.max(0, Math.min(10_000, Math.floor(Number(params.get("offset")) || 0)));
  const limit = Math.max(1, Math.min(50, Math.floor(Number(params.get("limit")) || 20)));

  const rows = await prisma.trainingTest.findMany({
    where: {
      userId: user.id,
      generationMode: isMock ? "mock" : { not: "mock" },
      retryRootTestId: null,
      ...(selectedCourse ? { courseId: selectedCourse.id } : {}),
      ...(status === "active" || status === "completed" ? { status } : { status: { in: ["active", "completed"] } }),
      ...(delivery === "electronic" || delivery === "paper" ? { deliveryMode: delivery } : {}),
    },
    orderBy: sort === "oldest"
      ? [{ lastActivityAt: "asc" }, { createdAt: "asc" }]
      : sort === "score"
        ? [{ scorePercent: "desc" }, { lastActivityAt: "desc" }]
        : [{ lastActivityAt: "desc" }, { createdAt: "desc" }],
    take: 1000,
    select: {
      id: true,
      title: true,
      status: true,
      deliveryMode: true,
      selectedSubjects: true,
      questionCount: true,
      currentPosition: true,
      answeredCount: true,
      correctCount: true,
      scorePercent: true,
      retryRootTestId: true,
      retrySourceTestId: true,
      retryAttemptNumber: true,
      lastActivityAt: true,
      createdAt: true,
    },
  });

  const filtered = rows.flatMap((test) => {
    const subjects = normalizeSubjectKeys(test.selectedSubjects);
    if (subject && !subjects.includes(subject)) return [];
    if (search) {
      const searchable = `${test.title} ${subjects.map((key) => SUBJECT_LABELS[key]).join(" ")}`.toLocaleLowerCase("ar");
      if (!searchable.includes(search)) return [];
    }
    return [{
      id: test.id,
      title: test.title,
      status: test.status,
      deliveryMode: test.deliveryMode,
      subjects,
      questionCount: test.questionCount,
      currentPosition: test.currentPosition,
      answeredCount: test.answeredCount,
      correctCount: test.correctCount,
      scorePercent: test.scorePercent,
      retryRootTestId: test.retryRootTestId,
      retrySourceTestId: test.retrySourceTestId,
      retryAttemptNumber: test.retryAttemptNumber,
      lastActivityAt: test.lastActivityAt.toISOString(),
      createdAt: test.createdAt.toISOString(),
    }];
  });

  const tests = filtered.slice(offset, offset + limit);
  return NextResponse.json({ tests, total: filtered.length, hasMore: offset + tests.length < filtered.length }, { headers: { "Cache-Control": "no-store" } });
}
