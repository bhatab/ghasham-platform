import { randomUUID } from "crypto";

import { after, NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { logEvent } from "@/lib/logger";
import {
  getOrCreatePaperPdf,
} from "@/lib/paper-pdf-renderer";
import {
  personalizePaperTestPdf,
} from "@/lib/pdf-tracking";
import {
  ensurePaperTestCode,
} from "@/lib/paper-test-code";
import prisma from "@/lib/prisma";
import { paperPdfDownloadRateLimit } from "@/lib/ratelimit";
import { readClientIp } from "@/lib/security/client-ip";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function safeDownloadName(title: string) {
  const normalized = title
    .replace(/[\r\n"]/g, " ")
    .trim()
    .slice(0, 120);

  return normalized || "paper-test";
}

function studentDisplayName(firstName: string | null, lastName: string | null) {
  return [firstName, lastName].filter(Boolean).join(" ").trim() || "Student";
}

function getInternalBaseUrl() {
  const configured =
    process.env.PDF_RENDER_BASE_URL?.trim();

  if (configured) {
    return configured.replace(/\/+$/, "");
  }

  const port =
    process.env.PORT?.trim() || "3000";

  // Self-hosted Next.js: render through loopback instead of
  // going out through the public proxy/ngrok/domain.
  return `http://127.0.0.1:${port}`;
}

export async function GET(
  request: Request,
  context: {
    params: Promise<{
      testId: string;
    }>;
  },
) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json(
      {
        error: "UNAUTHORIZED",
      },
      {
        status: 401,
      },
    );
  }

  const { testId } =
    await context.params;

  const downloadLimit = await paperPdfDownloadRateLimit.limit(`${user.id}:${testId}`);
  if (!downloadLimit.success) {
    return NextResponse.json(
      { error: "RATE_LIMITED" },
      { status: 429, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  const banned = await prisma.bannedUsers.findUnique({
    where: { phone: user.phone },
    select: { id: true },
  });
  if (banned) {
    return NextResponse.json(
      { error: "ACCOUNT_BANNED" },
      { status: 403, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  const ensuredPaperCode =
    await ensurePaperTestCode(
      testId,
      user.id,
    );

  const test =
    await prisma.trainingTest.findFirst({
      where: {
        id: testId,
        userId: user.id,
        deliveryMode: "paper",
      },
      select: {
        id: true,
        title: true,
        paperCode: true,
        questionCount: true,
        createdAt: true,
        courseId: true,
        course: {
          select: {
            shortCode: true,
          },
        },
      },
    });

  if (!test) {
    return NextResponse.json(
      {
        error: "NOT_FOUND",
      },
      {
        status: 404,
      },
    );
  }

  const paperCode =
    test.paperCode ??
    ensuredPaperCode;

  if (paperCode === null) {
    return NextResponse.json(
      {
        error:
          "PAPER_TEST_CODE_UNAVAILABLE",
      },
      {
        status: 409,
      },
    );
  }

  const internalBaseUrl =
    getInternalBaseUrl();

  const renderUrl =
    `${internalBaseUrl}/tests/print/` +
    `${encodeURIComponent(test.id)}` +
    `?serverPdf=1`;

  const cookieHeader =
    request.headers.get("cookie") || "";

  try {
    const result =
      await getOrCreatePaperPdf({
        testId: test.id,
        paperCode,
        questionCount:
          test.questionCount,
        createdAt: test.createdAt,
        renderUrl,
        cookieHeader,
      });

    // Keep the cached PDF generic. Personalize only the response copy so every
    // download has its own trace ID and the cache never leaks one copy's metadata.
    const downloadId = randomUUID();
    const personalizedPdf = await personalizePaperTestPdf(result.pdf, {
      downloadId,
      userId: user.id,
      phone: user.phone,
      name: studentDisplayName(user.firstName, user.lastName),
      testId: test.id,
      testTitle: test.title,
      paperCode,
      courseId: test.courseId,
      courseCode: test.course.shortCode,
    });

    const ipAddress = readClientIp(request.headers, null);
    const userAgent = request.headers.get("user-agent")?.slice(0, 500) ?? null;
    after(() => logEvent("PAPER_TEST_PDF_DOWNLOADED", {
      downloadId,
      userId: user.id,
      testId: test.id,
      paperCode,
      courseId: test.courseId,
      courseCode: test.course.shortCode,
      ipAddress,
      userAgent,
      cache: result.cache,
    }));

    const fileName =
      `${safeDownloadName(test.title)}.pdf`;

    return new NextResponse(
      new Uint8Array(personalizedPdf),
      {
        status: 200,
        headers: {
          "Content-Type":
            "application/pdf",
          "Content-Disposition":
            `attachment; filename="paper-test.pdf"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
          "Content-Length":
            String(personalizedPdf.length),
          "Cache-Control":
            "private, no-store",
          "X-Content-Type-Options":
            "nosniff",
          "X-Paper-PDF-Cache":
            result.cache,
          "X-Ghasham-Document-Id":
            downloadId,
        },
      },
    );
  } catch (error) {
    console.error(
      "Paper PDF generation failed",
      {
        testId,
        error,
      },
    );

    return NextResponse.json(
      {
        error:
          "PAPER_PDF_GENERATION_FAILED",
      },
      {
        status: 500,
      },
    );
  }
}
