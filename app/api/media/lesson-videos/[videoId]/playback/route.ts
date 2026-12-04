import { NextResponse } from "next/server";
import { createHmac } from "node:crypto";

import { getCurrentUser } from "@/lib/auth";
import { apiError } from "@/lib/http/api";
import prisma from "@/lib/prisma";
import { hasTeacherScope } from "@/lib/teacher-access";
import type { BookSubject } from "@/app/generated/prisma/enums";

type MediaSource = { url: string; mimeType: string };

function collectSources(value: unknown, sources: MediaSource[], seen: Set<string>, baseUrl: string) {
  if (!value || typeof value !== "object") return;
  if (Array.isArray(value)) {
    for (const item of value) collectSources(item, sources, seen, baseUrl);
    return;
  }
  const record = value as Record<string, unknown>;
  const urlValue = record.url ?? record.src;
  if (typeof urlValue === "string") {
    try {
      const url = new URL(urlValue, baseUrl);
      const path = url.pathname.toLowerCase();
      if ([".m3u8", ".mpd", ".mp4"].some((extension) => path.endsWith(extension)) && !seen.has(url.href)) {
        seen.add(url.href);
        const declared = record.mediatype ?? record.mimeType ?? record.type;
        // OpenCast's `mediatype` often contains a media-package flavor such as
        // `presenter/delivery`, not an HTTP MIME type. Treat only recognized
        // playback MIME values as authoritative; infer the actual type from
        // the asset extension otherwise. This matters because the returned
        // signed gateway URL itself has no `.mp4`/`.m3u8` extension.
        const declaredMime = typeof declared === "string" && /^(?:video\/|application\/(?:vnd\.apple\.mpegurl|x-mpegurl|dash\+xml))/i.test(declared)
          ? declared
          : null;
        const mimeType = declaredMime
          ?? (path.endsWith(".m3u8") ? "application/vnd.apple.mpegurl" : path.endsWith(".mpd") ? "application/dash+xml" : "video/mp4");
        sources.push({ url: url.href, mimeType });
      }
    } catch { /* Ignore malformed or non-URL values from the media catalog. */ }
  }
  for (const child of Object.values(record)) collectSources(child, sources, seen, baseUrl);
}

function sourcePriority(source: MediaSource) {
  if (/mpegurl/i.test(source.mimeType) || source.url.includes(".m3u8")) return 0;
  if (/dash\+xml/i.test(source.mimeType) || source.url.includes(".mpd")) return 1;
  return 2;
}

type TeacherGrant = { userId: string; courseId: string; subject: BookSubject };

function createPlaybackUrl(url: string, videoId: string, gatewayUrl: string, secret: string, teacher?: TeacherGrant) {
  const expiresAt = Math.floor(Date.now() / 1000) + 15 * 60;
  const payload = Buffer.from(JSON.stringify({ url, videoId, exp: expiresAt, ...(teacher ? { teacher } : {}) })).toString("base64url");
  const signature = createHmac("sha256", secret).update(payload).digest("base64url");
  return `${gatewayUrl.replace(/\/$/, "")}/hls/${payload}.${signature}`;
}

export async function GET(request: Request, { params }: { params: Promise<{ videoId: string }> }) {
  const user = await getCurrentUser();
  const { videoId } = await params;
  const video = await prisma.lessonVideo.findUnique({
    where: { id: videoId },
    select: {
      id: true, provider: true, opencastEventId: true, streamingFlavor: true,
      durationSeconds: true, status: true, approvedAt: true, downloadAllowed: true,
      lesson: { select: { isVisibleInVideos: true, section: { select: { curriculum: { select: { courseId: true, subject: true, course: { select: { isActive: true } } } } } } } },
    },
  });
  const freeVideo = video ? null : await prisma.freeExplanationLesson.findFirst({ where: { id: videoId, status: "ready", opencastEventId: { not: null }, explanation: { isVisible: true } }, select: { id: true, opencastEventId: true } });
  if (!video && !freeVideo) return apiError("VIDEO_NOT_FOUND", 404);
  if (video && (!video.lesson.isVisibleInVideos || !video.lesson.section.curriculum.course.isActive)) return apiError("VIDEO_NOT_FOUND", 404);
  if (!user && !freeVideo) return apiError("UNAUTHORIZED", 401);
  if (video && (video.provider !== "opencast" || !video.opencastEventId)) return apiError("VIDEO_NOT_FOUND", 404);
  if (video && (video.status !== "ready" || !video.approvedAt)) return apiError("VIDEO_NOT_READY", 409);
  if (new URL(request.url).searchParams.get("download") === "1" && (!video || !video.downloadAllowed)) return apiError("VIDEO_DOWNLOAD_NOT_ALLOWED", 403);

  const courseId = video?.lesson.section.curriculum.courseId;
  let teacherGrant: TeacherGrant | undefined;
  if (courseId && !user?.isAdmin) {
    if (!user) return apiError("UNAUTHORIZED", 401);
    const [access, teacherAccess] = await Promise.all([
      prisma.activatedCourses.findUnique({ where: { userId_courseId: { userId: user.id, courseId } }, select: { isActive: true } }),
      hasTeacherScope(user.phone, courseId, video!.lesson.section.curriculum.subject),
    ]);
    if (!access?.isActive && !teacherAccess) return apiError("COURSE_ACCESS_REQUIRED", 403);
    if (!access?.isActive && teacherAccess) teacherGrant = { userId: user.id, courseId, subject: video!.lesson.section.curriculum.subject };
  }

  const apiBase = process.env.OPENCAST_API_URL?.trim();
  const username = process.env.OPENCAST_API_USERNAME;
  const password = process.env.OPENCAST_API_PASSWORD;
  const gatewayUrl = process.env.HLS_GATEWAY_URL?.trim();
  const gatewaySecret = process.env.HLS_GATEWAY_SECRET;
  const mediaOrigins = (process.env.OPENCAST_MEDIA_ORIGINS ?? "").split(",").map((origin) => origin.trim()).filter(Boolean);
  const publicMediaOrigins = (process.env.OPENCAST_PUBLIC_MEDIA_ORIGINS ?? "").split(",").map((origin) => origin.trim()).filter(Boolean);
  if (!apiBase || !username || !password || !gatewayUrl || !gatewaySecret || gatewaySecret.length < 32 || !mediaOrigins.length) return apiError("VIDEO_SERVICE_UNAVAILABLE", 503);

  const internalOrigin = (() => {
    try { return new URL(mediaOrigins[0]).origin; } catch { return ""; }
  })();
  if (!internalOrigin) return apiError("VIDEO_SERVICE_UNAVAILABLE", 503);
  const sourceOriginMap = new Map<string, string>();
  for (const origin of mediaOrigins) {
    try {
      const parsed = new URL(origin).origin;
      sourceOriginMap.set(parsed, parsed);
    } catch { /* Ignore invalid configured origins. */ }
  }
  for (const origin of publicMediaOrigins) {
    try { sourceOriginMap.set(new URL(origin).origin, internalOrigin); } catch { /* Ignore invalid configured origins. */ }
  }

  let endpoint: URL;
  try {
    endpoint = new URL("search/episode.json", apiBase.endsWith("/") ? apiBase : `${apiBase}/`);
  } catch { return apiError("VIDEO_SERVICE_UNAVAILABLE", 503); }
  endpoint.searchParams.set("id", video?.opencastEventId ?? freeVideo!.opencastEventId!);
  endpoint.searchParams.set("sign", "true");
  endpoint.searchParams.set("limit", "1");

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(endpoint, {
      headers: { Authorization: `Basic ${Buffer.from(`${username}:${password}`).toString("base64")}`, Accept: "application/json" },
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) return apiError("VIDEO_SERVICE_UNAVAILABLE", 503);
    const payload: unknown = await response.json();
    const candidates: MediaSource[] = [];
    collectSources(payload, candidates, new Set(), `${mediaOrigins[0].replace(/\/$/, "")}/`);
    const sources = candidates.flatMap((source) => {
      // DASH manifests are not rewritten by this gateway. Prefer HLS, but keep
      // the signed MP4 fallback for OpenCast profiles that publish MP4 only.
      if (/dash\+xml/i.test(source.mimeType) || source.url.toLowerCase().includes(".mpd")) return [];
      try {
        const url = new URL(source.url);
        const trustedInternalOrigin = sourceOriginMap.get(url.origin);
        if (!trustedInternalOrigin) return [];
        // Keep published links usable by OpenCast's browser player while the
        // platform proxy uses the private Docker address. Only exact origins
        // from configuration can be translated.
        url.host = new URL(trustedInternalOrigin).host;
        url.protocol = new URL(trustedInternalOrigin).protocol;
        return [{ ...source, url: url.href }];
      } catch { return []; }
    }).sort((a, b) => sourcePriority(a) - sourcePriority(b));
    const hlsSources = sources.filter((source) => /mpegurl/i.test(source.mimeType) || source.url.toLowerCase().includes(".m3u8"));
    const playableSources = hlsSources.length ? hlsSources : sources.filter((source) => /video\/mp4/i.test(source.mimeType));
    if (!playableSources.length) return apiError("VIDEO_NOT_PUBLISHED", 409);

    const protectedSources = playableSources.map((source) => ({
      mimeType: source.mimeType,
      url: createPlaybackUrl(source.url, video?.id ?? freeVideo!.id, gatewayUrl, gatewaySecret, teacherGrant),
    }));

    const displayName = user ? [user.firstName, user.lastName].filter(Boolean).join(" ").trim() : "";
    return NextResponse.json({
      sources: protectedSources,
      durationSeconds: video?.durationSeconds ?? null,
      ...(user ? { watermark: { name: displayName, phone: user.phone } } : {}),
    }, { headers: { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" } });
  } catch {
    return apiError("VIDEO_SERVICE_UNAVAILABLE", 503);
  } finally {
    clearTimeout(timeout);
  }
}
