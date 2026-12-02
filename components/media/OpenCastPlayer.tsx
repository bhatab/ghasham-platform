"use client";

import { Download, Maximize, Pause, PictureInPicture2, Play, RotateCcw, RotateCw, Settings2, Volume2, VolumeX } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { updateLessonProgress } from "@/actions/lessons";

type Source = { url: string; mimeType: string };
type PlaybackResponse = { sources?: Source[]; downloadUrl?: string | null; watermark?: { name: string; phone: string }; durationSeconds?: number | null };
type Variant = { id: number; height: number | null; bandwidth: number; active: boolean };

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

function formatTime(seconds: number) {
  const value = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, "0")}`;
}

function phoneForWatermark(phone: string) {
  return phone.replace(/\D/g, "");
}

export function OpenCastPlayer({ videoId, startSeconds = 0, endSeconds = null, lessonId, initialWatchedSeconds = 0, initiallyCompleted = false, trackProgress = true }: { videoId: string; startSeconds?: number; endSeconds?: number | null; lessonId: string; initialWatchedSeconds?: number; initiallyCompleted?: boolean; trackProgress?: boolean }) {
  const shellRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const playerRef = useRef<import("shaka-player").default.Player | null>(null);
  const [error, setError] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(startSeconds);
  const [duration, setDuration] = useState(endSeconds ?? 0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [variants, setVariants] = useState<Variant[]>([]);
  const [quality, setQuality] = useState("auto");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [watermark, setWatermark] = useState("");
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [watermarkPosition, setWatermarkPosition] = useState({ x: 10, y: 16 });
  const lastSavedAt = useRef(0);
  const completedSent = useRef(initiallyCompleted);

  const saveProgress = useCallback((forceComplete = false) => {
    const video = videoRef.current;
    if (!trackProgress || !video) return;
    const time = Math.max(0, Math.floor(video.currentTime || 0));
    const total = Math.max(0, video.duration || 0);
    const complete = forceComplete || (total > 0 && time / total >= 0.9);
    if (complete && !completedSent.current) {
      completedSent.current = true;
      window.dispatchEvent(new CustomEvent("ghasham:lesson-completion", { detail: { lessonId, completed: true } }));
    }
    void updateLessonProgress(lessonId, time, complete);
  }, [lessonId, trackProgress]);

  const moveWatermark = useCallback(() => {
    setWatermarkPosition({ x: 7 + Math.random() * 74, y: 9 + Math.random() * 76 });
  }, []);

  useEffect(() => {
    let disposed = false;
    let renewalTimer = 0;
    let renewalInFlight = false;
    let lastRenewalAt = Date.now();
    let renewOnForeground = () => {};
    const video = videoRef.current;
    if (!video) return;

    const load = async () => {
      try {
        const response = await fetch(`/api/media/lesson-videos/${encodeURIComponent(videoId)}/playback`, { cache: "no-store" });
        if (!response.ok) throw new Error("Playback unavailable");
        const payload = await response.json() as PlaybackResponse;
        const source = payload.sources?.find((item) => /mpegurl|dash\+xml/i.test(item.mimeType)) ?? payload.sources?.[0];
        if (!source) throw new Error("No playable media source");
        if (disposed) return;
        setDownloadUrl(payload.downloadUrl ?? null);
        const displayName = payload.watermark?.name?.trim();
        const phone = payload.watermark?.phone ? phoneForWatermark(payload.watermark.phone) : "";
        setWatermark([displayName, phone].filter(Boolean).join(" · "));
        const isAdaptiveSource = /mpegurl|dash\+xml/i.test(source.mimeType);
        let player: import("shaka-player").default.Player | null = null;
        if (isAdaptiveSource) {
          const shaka = (await import("shaka-player")).default;
          shaka.polyfill.installAll();
          if (!shaka.Player.isBrowserSupported()) throw new Error("Unsupported browser");
          player = new shaka.Player();
          playerRef.current = player;
          await player.attach(video);
          player.configure({ streaming: { retryParameters: { maxAttempts: 4 }, alwaysStreamText: false } });
          player.addEventListener("error", () => setError(true));
          await player.load(source.url);
        } else if (/video\/mp4/i.test(source.mimeType) || /\.mp4(?:$|[?#])/i.test(source.url)) {
          // OpenCast may publish only a progressive MP4 when straight-to-
          // publishing is selected. Keep it behind the signed gateway and let
          // the browser's native media pipeline play it; Shaka expects an
          // adaptive HLS/DASH manifest and cannot use this as one.
          video.src = source.url;
          await new Promise<void>((resolve, reject) => {
            const cleanup = () => {
              video.removeEventListener("loadedmetadata", onLoaded);
              video.removeEventListener("error", onError);
            };
            const onLoaded = () => { cleanup(); resolve(); };
            const onError = () => { cleanup(); reject(new Error("MP4 media failed to load")); };
            video.addEventListener("loadedmetadata", onLoaded, { once: true });
            video.addEventListener("error", onError, { once: true });
            video.load();
          });
        } else {
          throw new Error("Unsupported media source");
        }
        if (disposed) {
          if (player) await player.destroy();
          return;
        }
        const tracks = player?.getVariantTracks().map((track) => ({ id: track.id, height: track.height, bandwidth: track.bandwidth, active: track.active })) ?? [];
        setVariants(tracks);
        video.currentTime = Math.max(startSeconds, initialWatchedSeconds);
        setDuration(endSeconds ?? video.duration ?? payload.durationSeconds ?? 0);
        if (endSeconds !== null && endSeconds <= startSeconds) throw new Error("Invalid clip range");

        const renewPlayback = async () => {
          if (disposed || renewalInFlight || !navigator.onLine) return;
          renewalInFlight = true;
          try {
            // Re-check enrollment and renew the one-hour HLS grants without
            // losing the student's current position or play/pause state.
            const renewal = await fetch(`/api/media/lesson-videos/${encodeURIComponent(videoId)}/playback`, { cache: "no-store" });
            if (!renewal.ok) return;
            const nextPayload = await renewal.json() as PlaybackResponse;
            const nextSource = nextPayload.sources?.find((item) => /mpegurl/i.test(item.mimeType)) ?? nextPayload.sources?.[0];
            if (!nextSource || disposed) return;
            const position = video.currentTime;
            const wasPlaying = !video.paused;
            const activePlayer = playerRef.current;
            if (activePlayer) {
              await activePlayer.load(nextSource.url, position);
            } else {
              // Renew the expiring signed grant for progressive MP4 playback
              // without losing the student's position or play state.
              video.src = nextSource.url;
              await new Promise<void>((resolve, reject) => {
                const cleanup = () => {
                  video.removeEventListener("loadedmetadata", onLoaded);
                  video.removeEventListener("error", onError);
                };
                const onLoaded = () => { cleanup(); resolve(); };
                const onError = () => { cleanup(); reject(new Error("MP4 renewal failed")); };
                video.addEventListener("loadedmetadata", onLoaded, { once: true });
                video.addEventListener("error", onError, { once: true });
                video.load();
              });
              video.currentTime = position;
            }
            if (disposed) return;
            lastRenewalAt = Date.now();
            setDownloadUrl(nextPayload.downloadUrl ?? null);
            setVariants(activePlayer?.getVariantTracks().map((track) => ({ id: track.id, height: track.height, bandwidth: track.bandwidth, active: track.active })) ?? []);
            if (wasPlaying) await video.play();
          } catch {
            // Leave the current media session alone and retry at the next
            // interval/foreground event while its existing grant is valid.
          } finally {
            renewalInFlight = false;
          }
        };
        renewalTimer = window.setInterval(() => { void renewPlayback(); }, 35 * 60 * 1000);
        renewOnForeground = () => {
          if (document.visibilityState === "visible" && Date.now() - lastRenewalAt > 30 * 60 * 1000) void renewPlayback();
        };
        document.addEventListener("visibilitychange", renewOnForeground);
      } catch {
        if (!disposed) setError(true);
      }
    };
    void load();
    const onTime = () => {
      setCurrentTime(video.currentTime);
      if (trackProgress && video.duration > 0 && video.currentTime / video.duration >= 0.9 && !completedSent.current) saveProgress(true);
      if (endSeconds !== null && video.currentTime >= endSeconds) {
        video.pause();
        video.currentTime = endSeconds;
      }
    };
    const onMetadata = () => setDuration(endSeconds ?? video.duration);
    const onEnded = () => saveProgress(true);
    video.addEventListener("timeupdate", onTime);
    video.addEventListener("loadedmetadata", onMetadata);
    video.addEventListener("ended", onEnded);
    const watermarkTimer = window.setInterval(moveWatermark, 4500 + Math.random() * 3000);
    const progressTimer = window.setInterval(() => {
      if (trackProgress && !video.paused && video.currentTime - lastSavedAt.current >= 15) {
        lastSavedAt.current = video.currentTime;
        saveProgress(false);
      }
    }, 2500);
    return () => {
      disposed = true;
      window.clearInterval(renewalTimer);
      document.removeEventListener("visibilitychange", renewOnForeground);
      window.clearInterval(watermarkTimer);
      window.clearInterval(progressTimer);
      video.removeEventListener("timeupdate", onTime);
      video.removeEventListener("loadedmetadata", onMetadata);
      video.removeEventListener("ended", onEnded);
      saveProgress(false);
      const player = playerRef.current;
      playerRef.current = null;
      if (player) void player.destroy();
      else { video.pause(); video.removeAttribute("src"); video.load(); }
    };
  }, [endSeconds, initialWatchedSeconds, moveWatermark, saveProgress, startSeconds, trackProgress, videoId]);

  const seek = (seconds: number) => {
    const video = videoRef.current;
    if (!video) return;
    const min = startSeconds;
    const max = endSeconds ?? video.duration;
    video.currentTime = Math.min(max, Math.max(min, seconds));
  };

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) void video.play(); else video.pause();
  };

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else if (shellRef.current?.requestFullscreen) void shellRef.current.requestFullscreen();
  };

  const changeQuality = (value: string) => {
    setQuality(value);
    if (value === "auto") {
      playerRef.current?.configure({ abr: { enabled: true } });
      return;
    }
    const track = playerRef.current?.getVariantTracks().find((item) => String(item.id) === value);
    if (track) {
      playerRef.current?.configure({ abr: { enabled: false } });
      playerRef.current?.selectVariantTrack(track, true);
    }
  };

  const onKeys = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement || event.target instanceof HTMLButtonElement) return;
    if (event.key === "ArrowLeft") { event.preventDefault(); seek(currentTime - 10); }
    else if (event.key === "ArrowRight") { event.preventDefault(); seek(currentTime + 10); }
    else if (event.key === "ArrowUp") { event.preventDefault(); const value = Math.min(1, (videoRef.current?.volume ?? volume) + 0.05); setVolume(value); setMuted(value === 0); if (videoRef.current) { videoRef.current.volume = value; videoRef.current.muted = value === 0; } }
    else if (event.key === "ArrowDown") { event.preventDefault(); const value = Math.max(0, (videoRef.current?.volume ?? volume) - 0.05); setVolume(value); setMuted(value === 0); if (videoRef.current) { videoRef.current.volume = value; videoRef.current.muted = value === 0; } }
    else if (event.key === " " || event.key.toLowerCase() === "k") { event.preventDefault(); togglePlay(); }
    else if (event.key.toLowerCase() === "f") { event.preventDefault(); toggleFullscreen(); }
    else if (event.key.toLowerCase() === "m") { event.preventDefault(); const next = !muted; setMuted(next); if (videoRef.current) videoRef.current.muted = next; }
  };

  if (error) return <div role="status" className="grid aspect-video place-items-center rounded-2xl bg-black p-6 text-center text-sm font-bold text-white">تعذر تشغيل الفيديو. تحقق من اتصالك أو صلاحية المقرر.</div>;

  return <div ref={shellRef} tabIndex={0} onKeyDown={onKeys} aria-label="مشغل الفيديو" className="group relative isolate aspect-video overflow-hidden rounded-2xl bg-black text-white outline-none focus-visible:ring-2 focus-visible:ring-brand">
    <video ref={videoRef} playsInline preload="metadata" className="size-full object-contain" onClick={() => { shellRef.current?.focus(); togglePlay(); }} onPlay={() => setPlaying(true)} onPause={() => { setPlaying(false); saveProgress(false); }} />
    {watermark && <div aria-hidden="true" className="pointer-events-none absolute z-10 max-w-[82%] -translate-x-1/2 -translate-y-1/2 rotate-[-35deg] select-none whitespace-nowrap rounded-sm bg-black/10 px-2 py-1 text-[10px] font-bold tracking-wide text-white/40 transition-[left,top] duration-[2500ms] sm:text-xs" style={{ left: `${watermarkPosition.x}%`, top: `${watermarkPosition.y}%` }}>{watermark}</div>}
    <div className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/90 via-black/60 to-transparent px-3 pb-3 pt-12 opacity-100 transition-opacity sm:px-4 sm:pb-4 sm:group-hover:opacity-100">
      <input aria-label="موضع الفيديو" type="range" min={startSeconds} max={duration || 1} step="0.1" value={Math.max(startSeconds, Math.min(currentTime, duration || currentTime))} onChange={(event) => seek(Number(event.target.value))} className="mb-2 h-1.5 w-full cursor-pointer accent-white" />
      <div className="flex items-center gap-1.5 sm:gap-2">
        <button type="button" aria-label={playing ? "إيقاف مؤقت" : "تشغيل"} onClick={togglePlay} className="grid size-9 shrink-0 place-items-center rounded-lg hover:bg-white/15">{playing ? <Pause className="size-5" /> : <Play className="size-5" />}</button>
        <button type="button" aria-label="إرجاع 10 ثوانٍ" onClick={() => seek(currentTime - 10)} className="grid size-9 shrink-0 place-items-center rounded-lg hover:bg-white/15"><RotateCcw className="size-4" /></button>
        <button type="button" aria-label="تقديم 10 ثوانٍ" onClick={() => seek(currentTime + 10)} className="grid size-9 shrink-0 place-items-center rounded-lg hover:bg-white/15"><RotateCw className="size-4" /></button>
        <span className="min-w-[74px] text-xs tabular-nums">{formatTime(currentTime)} / {formatTime(duration)}</span>
        <div className="flex items-center gap-1">
          <button type="button" aria-label={muted ? "إلغاء كتم الصوت" : "كتم الصوت"} onClick={() => { const next = !muted; setMuted(next); if (videoRef.current) videoRef.current.muted = next; }} className="grid size-9 place-items-center rounded-lg hover:bg-white/15">{muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}</button>
          <input aria-label="الصوت" type="range" min="0" max="1" step="0.05" value={muted ? 0 : volume} onChange={(event) => { const next = Number(event.target.value); setVolume(next); setMuted(next === 0); if (videoRef.current) { videoRef.current.volume = next; videoRef.current.muted = next === 0; } }} className="w-12 accent-white sm:w-16" />
        </div>
        <span className="flex-1" />
        {downloadUrl && <a href={downloadUrl} target="_blank" rel="noreferrer" aria-label="تنزيل الفيديو" title="تنزيل الفيديو" className="grid size-9 shrink-0 place-items-center rounded-lg hover:bg-white/15"><Download className="size-4" /></a>}
        <button type="button" aria-label="الإعدادات" aria-expanded={settingsOpen} onClick={() => setSettingsOpen((value) => !value)} className="grid size-9 shrink-0 place-items-center rounded-lg hover:bg-white/15"><Settings2 className="size-4" /></button>
        {typeof document !== "undefined" && "pictureInPictureEnabled" in document && <button type="button" aria-label="نافذة داخل نافذة" onClick={() => { const video = videoRef.current; if (video && document.pictureInPictureEnabled) void (document.pictureInPictureElement ? document.exitPictureInPicture() : video.requestPictureInPicture()); }} className="grid size-9 shrink-0 place-items-center rounded-lg hover:bg-white/15"><PictureInPicture2 className="size-4" /></button>}
        <button type="button" aria-label="ملء الشاشة" onClick={toggleFullscreen} className="grid size-9 shrink-0 place-items-center rounded-lg hover:bg-white/15"><Maximize className="size-4" /></button>
      </div>
    </div>
    {settingsOpen && <div className="absolute bottom-[4.8rem] right-3 z-30 grid min-w-44 gap-3 rounded-xl border border-white/15 bg-black/90 p-3 shadow-xl backdrop-blur" dir="rtl">
      <label className="grid gap-1 text-xs font-bold">السرعة<select value={speed} onChange={(event) => { const value = Number(event.target.value); setSpeed(value); if (videoRef.current) videoRef.current.playbackRate = value; }} className="h-9 rounded-lg border border-white/20 bg-neutral-900 px-2 text-sm">{SPEEDS.map((value) => <option key={value} value={value}>{value === 1 ? "عادي" : `${value}×`}</option>)}</select></label>
      <label className="grid gap-1 text-xs font-bold">الجودة<select value={quality} onChange={(event) => changeQuality(event.target.value)} className="h-9 rounded-lg border border-white/20 bg-neutral-900 px-2 text-sm"><option value="auto">تلقائي</option>{variants.filter((item): item is Variant & { height: number } => typeof item.height === "number" && item.height > 0).sort((a, b) => b.height - a.height).map((item) => <option key={item.id} value={item.id}>{item.height}p</option>)}</select></label>
    </div>}
    <span className="sr-only" aria-live="polite">{playing ? "يعمل الفيديو" : "الفيديو متوقف"}</span>
  </div>;
}
