"use client";

import { ChevronLeft, Maximize, Pause, Play, Settings2, Volume2, VolumeX } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";

import { updateLessonProgress } from "@/actions/lessons";
import { readOfflineVideo } from "@/features/test-prep/client/offline-store";

type Source = { url: string; mimeType: string };
type PlaybackResponse = { sources?: Source[]; watermark?: { name: string; phone: string }; durationSeconds?: number | null };
type Variant = { id: number; height: number | null; bandwidth: number; active: boolean };
type SettingsPage = "main" | "speed" | "quality";
const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

function formatTime(seconds: number) {
  const value = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, "0")}`;
}
function phoneForWatermark(phone: string) { return phone.replace(/\D/g, ""); }

export function OpenCastPlayer({ videoId, offlineVideoId = videoId, startSeconds = 0, endSeconds = null, lessonId, initiallyCompleted = false, trackProgress = true, resumeKey = videoId, posterTitle = "", posterSubtitle = "" }: { videoId: string; offlineVideoId?: string; startSeconds?: number; endSeconds?: number | null; lessonId: string; initiallyCompleted?: boolean; trackProgress?: boolean; resumeKey?: string; posterTitle?: string; posterSubtitle?: string }) {
  const t = useTranslations("Lessons");
  const locale = useLocale();
  const rtl = locale.startsWith("ar");
  const shellRef = useRef<HTMLDivElement>(null);
  const settingsButtonRef = useRef<HTMLButtonElement>(null);
  const settingsMenuRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const playerRef = useRef<import("shaka-player").default.Player | null>(null);
  const controlsTimer = useRef<number | null>(null);
  const tapActionTimer = useRef<number | null>(null);
  const playingRef = useRef(false);
  const settingsOpenRef = useRef(false);
  const lastTap = useRef<{ time: number; x: number; y: number } | null>(null);
  const [error, setError] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [mediaReady, setMediaReady] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [currentTime, setCurrentTime] = useState(startSeconds);
  const [duration, setDuration] = useState(endSeconds ?? 0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [customSpeed, setCustomSpeed] = useState(1);
  const [variants, setVariants] = useState<Variant[]>([]);
  const [quality, setQuality] = useState("auto");
  const [settingsPage, setSettingsPage] = useState<SettingsPage>("main");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [watermark, setWatermark] = useState<{ name: string; phone: string } | null>(null);
  const [watermarkPosition, setWatermarkPosition] = useState({ x: 10, y: 16 });
  const lastSavedAt = useRef(0);
  const completedSent = useRef(initiallyCompleted);
  const minTime = Math.max(0, startSeconds);
  const maxTime = endSeconds !== null ? Math.max(minTime, endSeconds) : duration;
  const qualityOptions = useMemo(() => Array.from(new Map(variants.filter((item) => typeof item.height === "number" && item.height > 0).sort((a, b) => (b.height ?? 0) - (a.height ?? 0)).map((item) => [item.height!, item])).values()), [variants]);

  const saveProgress = useCallback((forceComplete = false) => {
    const video = videoRef.current;
    if (!video) return;
    const time = Math.max(minTime, Math.floor(video.currentTime || minTime));
    try { localStorage.setItem(`ghasham:video-resume:${lessonId}:${resumeKey}`, String(time)); } catch { /* browser storage may be unavailable */ }
    if (!trackProgress) return;
    const total = endSeconds !== null ? Math.max(1, endSeconds - minTime) : Math.max(0, video.duration || 0);
    const elapsed = endSeconds !== null ? Math.max(0, time - minTime) : time;
    const complete = forceComplete || (total > 0 && elapsed / total >= 0.9);
    if (complete && !completedSent.current) {
      completedSent.current = true;
      window.dispatchEvent(new CustomEvent("ghasham:lesson-completion", { detail: { lessonId, completed: true } }));
    }
    if (navigator.onLine) void updateLessonProgress(lessonId, time, complete).catch(() => undefined);
  }, [endSeconds, lessonId, minTime, resumeKey, trackProgress]);

  const moveWatermark = useCallback(() => setWatermarkPosition({ x: 7 + Math.random() * 74, y: 9 + Math.random() * 76 }), []);
  const hideControlsLater = useCallback((delay = 2600) => {
    if (controlsTimer.current !== null) window.clearTimeout(controlsTimer.current);
    controlsTimer.current = window.setTimeout(() => {
      if (playingRef.current && !settingsOpenRef.current) setControlsVisible(false);
    }, delay);
  }, []);
  const revealControls = useCallback(() => { setControlsVisible(true); hideControlsLater(); }, [hideControlsLater]);

  useEffect(() => {
    if (!settingsOpen) return;
    const closeOnOutsidePointer = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (settingsMenuRef.current?.contains(target) || settingsButtonRef.current?.contains(target)) return;
      settingsOpenRef.current = false;
      setSettingsOpen(false);
      setSettingsPage("main");
    };
    document.addEventListener("pointerdown", closeOnOutsidePointer);
    return () => document.removeEventListener("pointerdown", closeOnOutsidePointer);
  }, [settingsOpen]);

  useEffect(() => {
    let disposed = false;
    let localObjectUrl = "";
    let renewalTimer = 0;
    let renewalInFlight = false;
    let lastRenewalAt = Date.now();
    const video = videoRef.current;
    if (!video) return;
    const load = async () => {
      try {
        if (!navigator.onLine) throw new Error("OFFLINE_PLAYBACK");
        const response = await fetch(`/api/media/lesson-videos/${encodeURIComponent(videoId)}/playback`, { cache: "no-store" });
        if (!response.ok) throw new Error("Playback unavailable");
        const payload = await response.json() as PlaybackResponse;
        const source = payload.sources?.find((item) => /mpegurl|dash\+xml/i.test(item.mimeType)) ?? payload.sources?.[0];
        if (!source) throw new Error("No playable media source");
        if (disposed) return;
        const displayName = payload.watermark?.name?.trim() ?? "";
        const phone = payload.watermark?.phone ? phoneForWatermark(payload.watermark.phone) : "";
        setWatermark({ name: displayName, phone });
        let player: import("shaka-player").default.Player | null = null;
        if (/mpegurl|dash\+xml/i.test(source.mimeType)) {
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
          video.src = source.url;
          await new Promise<void>((resolve, reject) => {
            const cleanup = () => { video.removeEventListener("loadedmetadata", onLoaded); video.removeEventListener("error", onError); };
            const onLoaded = () => { cleanup(); resolve(); };
            const onError = () => { cleanup(); reject(new Error("MP4 media failed to load")); };
            video.addEventListener("loadedmetadata", onLoaded, { once: true });
            video.addEventListener("error", onError, { once: true });
            video.load();
          });
        } else throw new Error("Unsupported media source");
        if (disposed) { if (player) await player.destroy(); return; }
        setVariants(player?.getVariantTracks().map((track) => ({ id: track.id, height: track.height, bandwidth: track.bandwidth, active: track.active })) ?? []);
        let saved = minTime;
        try {
          const local = Number(localStorage.getItem(`ghasham:video-resume:${lessonId}:${resumeKey}`));
          if (Number.isFinite(local) && local >= minTime) saved = local;
        } catch { /* use server lesson progress */ }
        const upper = endSeconds ?? video.duration ?? payload.durationSeconds ?? saved;
        const resumeAt = Math.max(minTime, Math.min(upper, saved));
        video.currentTime = resumeAt;
        setCurrentTime(resumeAt);
        setDuration(endSeconds ?? video.duration ?? payload.durationSeconds ?? 0);
        if (endSeconds !== null && endSeconds <= startSeconds) throw new Error("Invalid clip range");
        setMediaReady(true);

        const renewPlayback = async () => {
          if (disposed || renewalInFlight || !navigator.onLine) return;
          renewalInFlight = true;
          try {
            const renewal = await fetch(`/api/media/lesson-videos/${encodeURIComponent(videoId)}/playback`, { cache: "no-store" });
            if (!renewal.ok) return;
            const nextPayload = await renewal.json() as PlaybackResponse;
            const nextSource = nextPayload.sources?.find((item) => /mpegurl/i.test(item.mimeType)) ?? nextPayload.sources?.[0];
            if (!nextSource || disposed) return;
            const position = video.currentTime;
            const wasPlaying = !video.paused;
            const activePlayer = playerRef.current;
            if (activePlayer) await activePlayer.load(nextSource.url, position);
            else {
              video.src = nextSource.url;
              await new Promise<void>((resolve, reject) => {
                const cleanup = () => { video.removeEventListener("loadedmetadata", onLoaded); video.removeEventListener("error", onError); };
                const onLoaded = () => { cleanup(); resolve(); };
                const onError = () => { cleanup(); reject(new Error("MP4 renewal failed")); };
                video.addEventListener("loadedmetadata", onLoaded, { once: true }); video.addEventListener("error", onError, { once: true }); video.load();
              });
              video.currentTime = position;
            }
            if (disposed) return;
            lastRenewalAt = Date.now();
            if (wasPlaying) await video.play();
          } catch { /* keep the current session and retry later */ }
          finally { renewalInFlight = false; }
        };
        renewalTimer = window.setInterval(() => { void renewPlayback(); }, 10 * 60 * 1000);
        const renewOnForeground = () => { if (document.visibilityState === "visible" && Date.now() - lastRenewalAt > 9 * 60 * 1000) void renewPlayback(); };
        document.addEventListener("visibilitychange", renewOnForeground);
        (video as HTMLVideoElement & { __renewOnForeground?: () => void }).__renewOnForeground = renewOnForeground;
      } catch {
        try {
          const local = await readOfflineVideo(offlineVideoId);
          if (!local || disposed) throw new Error("NO_LOCAL_VIDEO");
          localObjectUrl = URL.createObjectURL(local.blob);
          video.src = localObjectUrl;
          setWatermark(local.metadata.watermark ?? null);
          await new Promise<void>((resolve, reject) => {
            const cleanup = () => { video.removeEventListener("loadedmetadata", onLoaded); video.removeEventListener("error", onError); };
            const onLoaded = () => { cleanup(); resolve(); };
            const onError = () => { cleanup(); reject(new Error("Local video failed to load")); };
            video.addEventListener("loadedmetadata", onLoaded, { once: true });
            video.addEventListener("error", onError, { once: true });
            video.load();
          });
          if (disposed) return;
          const saved = Number(localStorage.getItem(`ghasham:video-resume:${lessonId}:${resumeKey}`));
          const resumeAt = Math.max(minTime, Math.min(endSeconds ?? video.duration, Number.isFinite(saved) ? saved : minTime));
          video.currentTime = resumeAt;
          setCurrentTime(resumeAt);
          setDuration(endSeconds ?? video.duration);
          setMediaReady(true);
        } catch { if (!disposed) setError(true); }
      }
    };
    void load();
    const onTime = () => {
      setCurrentTime(video.currentTime);
      const total = endSeconds !== null ? endSeconds - minTime : video.duration;
      const watched = endSeconds !== null ? video.currentTime - minTime : video.currentTime;
      if (trackProgress && total > 0 && watched / total >= 0.9 && !completedSent.current) saveProgress(true);
      if (endSeconds !== null && video.currentTime >= endSeconds) { video.pause(); video.currentTime = endSeconds; }
    };
    const onMetadata = () => setDuration(endSeconds ?? video.duration);
    const onEnded = () => saveProgress(true);
    video.addEventListener("timeupdate", onTime); video.addEventListener("loadedmetadata", onMetadata); video.addEventListener("ended", onEnded);
    const watermarkTimer = window.setInterval(moveWatermark, 4500 + Math.random() * 3000);
    const progressTimer = window.setInterval(() => {
      if (!video.paused && video.currentTime - lastSavedAt.current >= 5) { lastSavedAt.current = video.currentTime; saveProgress(false); }
    }, 1500);
    return () => {
      disposed = true;
      window.clearInterval(renewalTimer); window.clearInterval(watermarkTimer); window.clearInterval(progressTimer);
      const renewOnForeground = (video as HTMLVideoElement & { __renewOnForeground?: () => void }).__renewOnForeground;
      if (renewOnForeground) document.removeEventListener("visibilitychange", renewOnForeground);
      if (controlsTimer.current !== null) window.clearTimeout(controlsTimer.current);
      video.removeEventListener("timeupdate", onTime); video.removeEventListener("loadedmetadata", onMetadata); video.removeEventListener("ended", onEnded);
      saveProgress(false);
      const player = playerRef.current; playerRef.current = null;
      if (player) void player.destroy(); else { video.pause(); video.removeAttribute("src"); video.load(); }
      if (localObjectUrl) URL.revokeObjectURL(localObjectUrl);
    };
  }, [endSeconds, lessonId, minTime, moveWatermark, offlineVideoId, resumeKey, saveProgress, startSeconds, trackProgress, videoId]);

  const seek = useCallback((seconds: number) => {
    const video = videoRef.current;
    if (!video) return;
    const maximum = endSeconds ?? video.duration;
    video.currentTime = Math.min(maximum, Math.max(minTime, seconds));
    setCurrentTime(video.currentTime);
    saveProgress(false);
  }, [endSeconds, minTime, saveProgress]);
  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video || !mediaReady) return;
    if (video.paused) { setHasStarted(true); void video.play(); } else video.pause();
    revealControls();
  }, [mediaReady, revealControls]);
  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else if (shellRef.current?.requestFullscreen) void shellRef.current.requestFullscreen();
  }, []);
  const changeQuality = (value: string) => {
    setQuality(value);
    if (value === "auto") { playerRef.current?.configure({ abr: { enabled: true } }); return; }
    const track = playerRef.current?.getVariantTracks().find((item) => String(item.id) === value);
    if (track) { playerRef.current?.configure({ abr: { enabled: false } }); playerRef.current?.selectVariantTrack(track, true); }
  };
  const changeSpeed = (value: number) => {
    const safe = Math.min(4, Math.max(0.25, value)); setSpeed(safe); setCustomSpeed(safe);
    if (videoRef.current) videoRef.current.playbackRate = safe;
  };
  const handlePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.target instanceof Element && event.target.closest("button,input,[data-player-controls]")) return;
    const now = Date.now(); const previous = lastTap.current; const rect = event.currentTarget.getBoundingClientRect();
    if (previous && now - previous.time < 320 && Math.abs(event.clientY - previous.y) < 80) {
      if (tapActionTimer.current !== null) window.clearTimeout(tapActionTimer.current);
      lastTap.current = null;
      if (event.pointerType === "touch") {
        const x = event.clientX - rect.left;
        if (x < rect.width * 0.38) seek(currentTime - 10);
        else if (x > rect.width * 0.62) seek(currentTime + 10);
        else togglePlay();
      }
      return;
    }
    lastTap.current = { time: now, x: event.clientX, y: event.clientY };
    if (tapActionTimer.current !== null) window.clearTimeout(tapActionTimer.current);
    tapActionTimer.current = window.setTimeout(() => {
      if (lastTap.current?.time !== now) return;
      lastTap.current = null;
      if (!(event.target instanceof Element) || !event.target.closest("button,input,[data-player-controls]")) togglePlay();
    }, 320);
  };
  const onKeys = useCallback((event: KeyboardEvent | React.KeyboardEvent<HTMLDivElement>) => {
    if (event.target instanceof HTMLElement && (event.target.isContentEditable || event.target.closest("input,textarea,select,button"))) return;
    revealControls();
    if (event.key === "ArrowLeft") { event.preventDefault(); seek(currentTime - 10); }
    else if (event.key === "ArrowRight") { event.preventDefault(); seek(currentTime + 10); }
    else if (event.key === "ArrowUp" || event.key === "ArrowDown") { event.preventDefault(); const value = Math.max(0, Math.min(1, volume + (event.key === "ArrowUp" ? 0.05 : -0.05))); setVolume(value); setMuted(value === 0); if (videoRef.current) { videoRef.current.volume = value; videoRef.current.muted = value === 0; } }
    else if (event.key === " " || event.key.toLowerCase() === "k") { event.preventDefault(); togglePlay(); }
    else if (event.key.toLowerCase() === "f") { event.preventDefault(); toggleFullscreen(); }
    else if (event.key.toLowerCase() === "m") { event.preventDefault(); const next = !muted; setMuted(next); if (videoRef.current) videoRef.current.muted = next; }
  }, [currentTime, muted, revealControls, seek, toggleFullscreen, togglePlay, volume]);
  useEffect(() => {
    const handleWindowKeyDown = (event: KeyboardEvent) => {
      if (shellRef.current && document.contains(shellRef.current)) onKeys(event);
    };
    window.addEventListener("keydown", handleWindowKeyDown);
    return () => window.removeEventListener("keydown", handleWindowKeyDown);
  }, [onKeys]);
  const menuSide = rtl ? "left-3" : "right-3";
  const progressMax = Math.max(minTime + 0.1, maxTime || minTime + 0.1);

  if (error) return <div role="status" className="grid aspect-video place-items-center rounded-2xl bg-black p-6 text-center text-sm font-bold text-white">{t("playbackError")}</div>;

  return <div ref={shellRef} tabIndex={0} onPointerMove={revealControls} onPointerDown={(event) => { if (!(event.target instanceof Element) || !event.target.closest("button,input,[data-player-controls]")) shellRef.current?.focus(); revealControls(); }} onPointerLeave={() => playingRef.current && hideControlsLater(500)} onPointerUp={handlePointerUp} onDoubleClick={(event) => { if (event.target instanceof Element && event.target.closest("button,input,[data-player-controls]")) return; if (tapActionTimer.current !== null) window.clearTimeout(tapActionTimer.current); lastTap.current = null; toggleFullscreen(); }} aria-label={t("videoPlayer")} className={`group relative isolate aspect-video overflow-hidden rounded-2xl bg-black text-white outline-none focus-visible:ring-2 focus-visible:ring-brand ${!controlsVisible && playing ? "cursor-none" : "cursor-default"}`}>
    <video ref={videoRef} crossOrigin="anonymous" playsInline preload="metadata" controlsList="nodownload noplaybackrate" disablePictureInPicture className="size-full object-contain" onPlay={() => { playingRef.current = true; setPlaying(true); setHasStarted(true); }} onPause={() => { playingRef.current = false; setPlaying(false); saveProgress(false); }} />
    {!hasStarted && <div className="absolute inset-0 z-10 grid place-items-center bg-gradient-to-br from-background/90 via-card/85 to-muted/90 p-4 text-center text-foreground"><div className="max-w-xl"><Image src="/brand/logo.svg" alt="Ghasham" width={96} height={64} className="mx-auto mb-3 h-12 w-auto sm:h-16"/><p className="line-clamp-2 text-lg font-black sm:text-2xl">{posterTitle}</p><p className="mt-1 line-clamp-2 text-sm font-bold text-muted-foreground sm:text-base">{posterSubtitle}</p><button type="button" disabled={!mediaReady} aria-label={t("play")} onClick={togglePlay} className="mx-auto mt-4 grid size-12 place-items-center rounded-full bg-brand text-white shadow-lg transition hover:bg-brand-hover disabled:cursor-wait disabled:opacity-60 sm:size-16"><Play className="size-5 fill-current sm:size-7"/></button><span className="sr-only">{t("pressPlay")}</span></div></div>}
    {watermark && hasStarted && <div aria-hidden="true" className="pointer-events-none absolute z-10 max-w-[82%] -translate-x-1/2 -translate-y-1/2 rotate-[-35deg] select-none whitespace-nowrap text-center text-[10px] font-bold leading-4 tracking-wide text-white/35 transition-[left,top] duration-[2500ms] sm:text-xs" style={{ left: `${watermarkPosition.x}%`, top: `${watermarkPosition.y}%` }}><span className="block">{watermark.name}</span>{watermark.phone && <span dir="ltr" className="block">{watermark.phone}</span>}</div>}
    <div data-player-controls className={`absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/90 via-black/55 to-transparent px-2 pb-2 pt-10 transition-opacity duration-200 sm:px-4 sm:pb-4 sm:pt-12 ${controlsVisible || !playing ? "opacity-100" : "pointer-events-none opacity-0"}`} onPointerDown={(event) => event.stopPropagation()}>
      <input aria-label={t("progress")} dir="ltr" type="range" min={minTime} max={progressMax} step="0.1" value={Math.max(minTime, Math.min(currentTime, progressMax))} onChange={(event) => seek(Number(event.target.value))} className="mb-2 h-1.5 w-full cursor-pointer accent-white" />
      <div dir={rtl ? "rtl" : "ltr"} className="flex items-center gap-0.5 sm:gap-2">
        <button type="button" disabled={!mediaReady} aria-label={playing ? t("pause") : t("play")} onClick={togglePlay} className="grid size-8 shrink-0 place-items-center rounded-lg hover:bg-white/15 disabled:opacity-50 sm:size-9">{playing ? <Pause className="size-5"/> : <Play className="size-5"/>}</button>
        <span dir="ltr" className="min-w-0 text-center text-[10px] tabular-nums sm:min-w-[90px] sm:text-xs">{formatTime(currentTime - minTime)} / {formatTime((endSeconds ?? duration) - minTime)}</span>
        <div className="flex items-center gap-0.5"><button type="button" aria-label={muted ? t("unmute") : t("mute")} onClick={() => { const next = !muted; setMuted(next); if (videoRef.current) videoRef.current.muted = next; }} className="grid size-8 place-items-center rounded-lg hover:bg-white/15 sm:size-9">{muted ? <VolumeX className="size-4"/> : <Volume2 className="size-4"/>}</button><input aria-label={t("volume")} dir="ltr" type="range" min="0" max="1" step="0.05" value={muted ? 0 : volume} onChange={(event) => { const next = Number(event.target.value); setVolume(next); setMuted(next === 0); if (videoRef.current) { videoRef.current.volume = next; videoRef.current.muted = next === 0; } }} className="hidden w-12 accent-white sm:block sm:w-16"/></div>
        <span className="flex-1"/>
        <button ref={settingsButtonRef} type="button" aria-label={t("settings")} aria-expanded={settingsOpen} onClick={() => { const open = !settingsOpenRef.current; settingsOpenRef.current = open; setSettingsOpen(open); setSettingsPage("main"); setControlsVisible(true); if (!open) hideControlsLater(); }} className="grid size-8 shrink-0 place-items-center rounded-lg hover:bg-white/15 sm:size-9"><Settings2 className="size-4"/></button>
        <button type="button" aria-label={t("fullscreen")} onClick={toggleFullscreen} className="grid size-8 shrink-0 place-items-center rounded-lg hover:bg-white/15 sm:size-9"><Maximize className="size-4"/></button>
      </div>
    </div>
    {settingsOpen && <div ref={settingsMenuRef} data-player-controls dir={rtl ? "rtl" : "ltr"} className={`absolute bottom-16 sm:bottom-[4.8rem] ${menuSide} z-30 grid min-w-[min(13rem,calc(100vw-2rem))] gap-1 rounded-xl border border-border bg-popover p-2 text-popover-foreground shadow-xl`} onPointerDown={(event) => event.stopPropagation()}>
      {settingsPage === "main" ? <>
        <button type="button" onClick={() => setSettingsPage("speed")} className="flex h-10 items-center justify-between rounded-lg px-3 text-sm font-bold hover:bg-accent"><span>{t("speed")}</span><span dir="ltr">{speed}×</span></button>
        {qualityOptions.length > 1 && <button type="button" onClick={() => setSettingsPage("quality")} className="flex h-10 items-center justify-between rounded-lg px-3 text-sm font-bold hover:bg-accent"><span>{t("quality")}</span><span>{quality === "auto" ? t("autoQuality") : `${qualityOptions.find((item) => String(item.id) === quality)?.height ?? ""}p`}</span></button>}
      </> : <>
        <button type="button" onClick={() => setSettingsPage("main")} className="flex h-9 items-center gap-2 rounded-lg px-3 text-start text-xs font-bold text-muted-foreground hover:bg-accent"><ChevronLeft className={`size-4 ${rtl ? "rotate-180" : ""}`}/>{settingsPage === "speed" ? t("speed") : t("quality")}</button>
        {settingsPage === "speed" ? <>
          <div className="grid grid-cols-3 gap-1">{SPEEDS.map((value) => <button key={value} type="button" onClick={() => changeSpeed(value)} className={`h-9 rounded-lg px-2 text-sm font-bold hover:bg-accent ${speed === value ? "bg-accent text-accent-foreground" : ""}`}>{value === 1 ? t("normalSpeed") : `${value}×`}</button>)}</div>
          <label className="grid gap-2 px-2 py-2 text-xs font-bold"><span className="sr-only">{t("customSpeedLabel")}</span><input aria-label={t("customSpeedLabel")} type="range" min="0.25" max="4" step="0.25" value={Math.min(customSpeed, 4)} onChange={(event) => changeSpeed(Number(event.target.value))} className="accent-brand"/><span dir="ltr" className="text-center tabular-nums">{customSpeed}×</span></label>
        </> : <div className="grid max-h-64 gap-1 overflow-y-auto">{[{ id: "auto", height: null }, ...qualityOptions].map((item) => <button key={item.id} type="button" onClick={() => { changeQuality(String(item.id)); setSettingsPage("main"); }} className={`flex h-9 items-center justify-between rounded-lg px-3 text-sm font-bold hover:bg-accent ${quality === String(item.id) ? "bg-accent text-accent-foreground" : ""}`}><span>{item.id === "auto" ? t("autoQuality") : `${item.height}p`}</span>{quality === String(item.id) && <span aria-hidden="true">✓</span>}</button>)}</div>}
      </>}
    </div>}
    <span className="sr-only" aria-live="polite">{playing ? t("playingStatus") : t("pausedStatus")}</span>
  </div>;
}
