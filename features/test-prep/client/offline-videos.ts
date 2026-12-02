import {
  getModePreference,
  getOfflineVideoInfo,
  listRecords,
  removeRecords,
  removeSetting,
  saveOfflineVideoChunk,
  saveOfflineVideoInfo,
  type OfflineVideoInfo,
} from "@/features/test-prep/client/offline-store";

export type OfflineVideoDownload = Pick<OfflineVideoInfo, "videoId" | "courseId" | "title" | "instructorName" | "version" | "subject" | "curriculumId" | "instructorId" | "curriculumTitle" | "sectionTitle" | "lessonTitle"> & {
  playbackUrl?: string;
  mediaVideoId?: string;
};

const CHUNK_BYTES = 4 * 1024 * 1024;

export async function downloadVideoForOffline(
  video: OfflineVideoDownload,
  onProgress?: (downloadedBytes: number, totalBytes: number | null) => void,
) {
  const preference = await getModePreference();
  if (!preference?.enabled) throw new Error("OFFLINE_MODE_DISABLED");
  if (!navigator.onLine) throw new Error("NO_INTERNET");

  const playbackUrl = video.playbackUrl ?? `/api/media/lesson-videos/${encodeURIComponent(video.videoId)}/playback`;
  const playbackResponse = await fetch(`${playbackUrl}${playbackUrl.includes("?") ? "&" : "?"}download=1`, {
    credentials: "same-origin", cache: "no-store",
  });
  if (!playbackResponse.ok) throw new Error("VIDEO_ACCESS_DENIED");
  const playback = await playbackResponse.json() as {
    sources?: Array<{ url: string; mimeType: string }>;
    watermark?: { name: string; phone: string };
  };
  const mp4 = playback.sources?.find((source) => /video\/mp4/i.test(source.mimeType) || /\.mp4(?:$|[?#])/i.test(source.url));
  if (!mp4) throw new Error("VIDEO_DOWNLOAD_NOT_SUPPORTED");

  const response = await fetch(mp4.url, { credentials: "omit", cache: "no-store" });
  if (!response.ok || !response.body) throw new Error("VIDEO_DOWNLOAD_FAILED");
  const totalBytesHeader = Number(response.headers.get("content-length"));
  const totalBytes = Number.isFinite(totalBytesHeader) && totalBytesHeader > 0 ? totalBytesHeader : null;
  const reader = response.body.getReader();
  let carry = new Uint8Array(0);
  let downloadedBytes = 0;
  let chunkCount = 0;
  const installed = await listRecords();
  const installedInfo = await getOfflineVideoInfo(video.videoId);
  const staleSameVersion = installedInfo ? [] : installed.filter((record) => record.kind === "video" && record.resourceId === video.videoId && record.version === video.version);
  if (staleSameVersion.length) await removeRecords(staleSameVersion.map((record) => record.id));
  let committed = false;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value?.byteLength) continue;
      downloadedBytes += value.byteLength;
      const combined = new Uint8Array(carry.byteLength + value.byteLength);
      combined.set(carry, 0);
      combined.set(value, carry.byteLength);
      let offset = 0;
      while (combined.byteLength - offset >= CHUNK_BYTES) {
        const chunk = combined.slice(offset, offset + CHUNK_BYTES);
        await saveOfflineVideoChunk(video.courseId, video.videoId, video.version, chunkCount, chunk.buffer);
        chunkCount += 1;
        offset += CHUNK_BYTES;
      }
      carry = combined.slice(offset);
      onProgress?.(downloadedBytes, totalBytes);
    }
    if (carry.byteLength) {
      await saveOfflineVideoChunk(video.courseId, video.videoId, video.version, chunkCount, carry.buffer);
      chunkCount += 1;
    }
    if (!downloadedBytes || (totalBytes !== null && downloadedBytes !== totalBytes)) throw new Error("VIDEO_DOWNLOAD_INCOMPLETE");

    await saveOfflineVideoInfo({
      videoId: video.videoId,
      mediaVideoId: video.mediaVideoId,
      courseId: video.courseId,
      title: video.title,
      instructorName: video.instructorName,
      version: video.version,
      mimeType: response.headers.get("content-type")?.split(";")[0] || "video/mp4",
      sizeBytes: downloadedBytes,
      chunkCount,
      subject: video.subject,
      curriculumId: video.curriculumId,
      instructorId: video.instructorId,
      curriculumTitle: video.curriculumTitle,
      sectionTitle: video.sectionTitle,
      lessonTitle: video.lessonTitle,
      watermark: playback.watermark,
    });
    committed = true;
    const oldChunks = installed.filter((record) => record.kind === "video" && record.resourceId === video.videoId && record.version !== video.version);
    if (oldChunks.length) await removeRecords(oldChunks.map((record) => record.id)).catch(() => undefined);
    onProgress?.(downloadedBytes, totalBytes ?? downloadedBytes);
  } catch (error) {
    if (!committed) {
      const current = await listRecords();
      const partial = current.filter((record) => record.kind === "video" && record.resourceId === video.videoId && record.version === video.version);
      if (partial.length) await removeRecords(partial.map((record) => record.id));
      const meta = installed.find((record) => record.kind === "video" && record.resourceId === video.videoId);
      if (!meta) await removeSetting(`offline-video:${video.videoId}`);
    }
    await reader.cancel().catch(() => undefined);
    throw error;
  }
}

export async function removeOfflineVideo(videoId: string) {
  const records = await listRecords();
  const chunks = records.filter((record) => record.kind === "video" && record.resourceId === videoId);
  if (chunks.length) await removeRecords(chunks.map((record) => record.id));
  await removeSetting(`offline-video:${videoId}`);
}
