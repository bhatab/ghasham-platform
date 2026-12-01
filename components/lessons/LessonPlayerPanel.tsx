"use client";

import Image from "next/image";
import {
  ClipboardCheck,
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Settings,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";

import { updateLessonProgress } from "@/actions/lessons";
import SelectMenu from "@/components/ui/SelectMenu";
import { useToast } from "@/components/ui/Toast";
import { OpenCastPlayer } from "@/components/media/OpenCastPlayer";

interface YoutubePlayer {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number;
  getDuration(): number;
  getVolume(): number;
  setVolume(volume: number): void;
  isMuted(): boolean;
  mute(): void;
  unMute(): void;
  setPlaybackRate(rate: number): void;
  destroy(): void;
}

interface YoutubeNamespace {
  Player: new (element: HTMLElement, options: Record<string, unknown>) => YoutubePlayer;
  PlayerState: { ENDED: number; PLAYING: number; PAUSED: number };
}

declare global {
  interface Window {
    YT?: YoutubeNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

type VideoOption = {
  id: string;
  youtubeVideoId: string | null;
  provider?: string;
  mediaVideoId?: string | null;
  durationSeconds?: number | null;
  status?: string;
  startSeconds?: number | null;
  endSeconds?: number | null;
  instructorId: string;
  instructorName: string;
  isDefault: boolean;
};

type Props = {
  lessonId: string;
  curriculumName: string;
  sectionName: string;
  lessonName: string;
  videos: VideoOption[];
  initialWatchedSeconds: number;
  initiallyCompleted: boolean;
  trackProgress?: boolean;
  showLessonTest?: boolean;
  lessonTestAvailable?: boolean;
};

let youtubeApiPromise: Promise<YoutubeNamespace> | null = null;
function loadYoutubeApi() {
  if (typeof window === "undefined") return Promise.reject(new Error("No window"));
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (youtubeApiPromise) return youtubeApiPromise;
  youtubeApiPromise = new Promise<YoutubeNamespace>((resolve) => {
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      if (window.YT) resolve(window.YT);
    };
    if (!document.getElementById("youtube-iframe-api")) {
      const script = document.createElement("script");
      script.id = "youtube-iframe-api";
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;
      document.head.appendChild(script);
    }
  });
  return youtubeApiPromise;
}

function formatTime(value: number) {
  const seconds = Math.max(0, Math.floor(Number.isFinite(value) ? value : 0));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}

function notifyLessonCompleted(lessonId: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("ghasham:lesson-completion", { detail: { lessonId, completed: true } }));
}

function revealModeFromCookie() {
  if (typeof document === "undefined") return "after_completion" as const;
  const value = document.cookie.split(";").map((item) => item.trim()).find((item) => item.startsWith("training_reveal_mode="))?.split("=")[1];
  return value === "immediate" ? "immediate" as const : "after_completion" as const;
}

export function LessonPlayerPanel(props: Props) {
  const t = useTranslations("Lessons");
  const router = useRouter();
  const toast = useToast();
  const [creatingTest, setCreatingTest] = useState(false);
  const trackProgress = props.trackProgress !== false;
  const showLessonTest = props.showLessonTest !== false;
  const lessonTestAvailable = props.lessonTestAvailable !== false;
  const defaultVideo = useMemo(() => props.videos.find((item) => item.isDefault) ?? props.videos[0] ?? null, [props.videos]);
  const [selectedVideoId, setSelectedVideoId] = useState(defaultVideo?.id ?? "");
  const selectedVideo = props.videos.find((video) => video.id === selectedVideoId) ?? defaultVideo;

  return (
    <div className="space-y-3">
      {selectedVideo?.provider === "opencast" && selectedVideo.mediaVideoId ? (
        <OpenCastPlayer key={`${selectedVideo.mediaVideoId}:${selectedVideo.startSeconds ?? 0}:${selectedVideo.endSeconds ?? "end"}`} videoId={selectedVideo.mediaVideoId} startSeconds={selectedVideo.startSeconds ?? 0} endSeconds={selectedVideo.endSeconds ?? null} lessonId={props.lessonId} initialWatchedSeconds={props.initialWatchedSeconds} initiallyCompleted={props.initiallyCompleted} trackProgress={trackProgress} />
      ) : (
        <CustomYoutubePlayer
          key={selectedVideo?.youtubeVideoId ?? "empty"}
          lessonId={props.lessonId}
          youtubeVideoId={selectedVideo?.youtubeVideoId ?? null}
          curriculumName={props.curriculumName}
          sectionName={props.sectionName}
          lessonName={props.lessonName}
          initialWatchedSeconds={props.initialWatchedSeconds}
          initiallyCompleted={props.initiallyCompleted}
          trackProgress={trackProgress}
        />
      )}

      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-3 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span className="text-xs font-black text-muted-foreground">{t("teacher")}</span>
          {props.videos.length > 0 ? (
            <SelectMenu<string>
              value={selectedVideo?.id ?? ""}
              onValueChange={setSelectedVideoId}
              options={props.videos.map((video) => ({ value: video.id, label: video.instructorName }))}
              placeholder={t("chooseTeacher")}
              ariaLabel={t("teacher")}
              className="max-w-xs flex-1 shadow-sm"
            />
          ) : <span className="text-sm font-bold text-muted-foreground">—</span>}
        </div>
        {showLessonTest && (
          <button
            type="button"
            disabled={creatingTest || !lessonTestAvailable}
            title={!lessonTestAvailable ? t("lessonTestNoQuestions") : undefined}
            onClick={async () => {
              if (creatingTest || !lessonTestAvailable) return;
              setCreatingTest(true);
              try {
                const response = await fetch("/api/tests/training/quick", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ mode: "lesson", lessonId: props.lessonId, count: 20, revealMode: revealModeFromCookie() }),
                });
                const payload = (await response.json().catch(() => ({}))) as { href?: string; error?: string };
                if (!response.ok || !payload.href) {
                  if (payload.error === "NO_QUESTIONS_AVAILABLE") router.refresh();
                  else toast.error(t("lessonTestError"));
                  return;
                }
                router.push(payload.href);
              } catch {
                toast.error(t("lessonTestError"));
              } finally {
                setCreatingTest(false);
              }
            }}
            className="inline-flex h-9 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-black text-white transition hover:bg-brand-hover disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100"
          >
            <ClipboardCheck className="size-4" />
            {creatingTest ? t("creatingLessonTest") : t("lessonTest")}
          </button>
        )}
      </div>
    </div>
  );
}

function CustomYoutubePlayer({
  lessonId,
  youtubeVideoId,
  curriculumName,
  sectionName,
  lessonName,
  initialWatchedSeconds,
  initiallyCompleted,
  trackProgress,
}: {
  lessonId: string;
  youtubeVideoId: string | null;
  curriculumName: string;
  sectionName: string;
  lessonName: string;
  initialWatchedSeconds: number;
  initiallyCompleted: boolean;
  trackProgress: boolean;
}) {
  const t = useTranslations("Lessons");
  const viewportRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YoutubePlayer | null>(null);
  const resumeAtRef = useRef(Math.max(0, initialWatchedSeconds));
  const saveAtRef = useRef(0);
  const completedSentRef = useRef(initiallyCompleted);
  const tapRef = useRef<{ at: number; timer: number | null }>({ at: 0, timer: null });
  const controlsHideTimerRef = useRef<number | null>(null);

  const [ready, setReady] = useState(false);
  const [started, setStarted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(100);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [rate, setRate] = useState(1);
  const [fullscreen, setFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "play" | "pause" | "back" | "forward"; token: number } | null>(null);

  const saveProgress = useCallback((forceComplete = false) => {
    if (!trackProgress || !playerRef.current) return;
    const time = Math.max(0, Math.floor(playerRef.current.getCurrentTime() || 0));
    const total = Math.max(0, playerRef.current.getDuration() || 0);
    const complete = forceComplete || (total > 0 && time / total >= 0.9);
    if (complete) {
      completedSentRef.current = true;
      notifyLessonCompleted(lessonId);
    }
    void updateLessonProgress(lessonId, time, complete);
  }, [lessonId, trackProgress]);

  useEffect(() => {
    if (!youtubeVideoId || !hostRef.current) return;
    let cancelled = false;
    let player: YoutubePlayer | null = null;

    loadYoutubeApi().then((YT) => {
      if (cancelled || !hostRef.current) return;
      player = new YT.Player(hostRef.current, {
        width: "100%",
        height: "100%",
        videoId: youtubeVideoId,
        playerVars: {
          controls: 0,
          autoplay: 0,
          disablekb: 1,
          fs: 0,
          playsinline: 1,
          rel: 0,
          iv_load_policy: 3,
          modestbranding: 1,
          origin: window.location.origin,
        },
        events: {
          onReady: () => {
            if (cancelled || !player) return;
            playerRef.current = player;
            player.pauseVideo();
            setReady(true);
            setVolume(player.getVolume?.() ?? 100);
            setCurrent(resumeAtRef.current);
          },
          onStateChange: (event: { data: number }) => {
            if (cancelled) return;
            if (event.data === YT.PlayerState.PLAYING) {
              setPlaying(true);
              setStarted(true);
            } else if (event.data === YT.PlayerState.PAUSED) {
              setPlaying(false);
              saveProgress(false);
            } else if (event.data === YT.PlayerState.ENDED) {
              setPlaying(false);
              saveProgress(true);
            }
          },
        },
      });
    }).catch(() => undefined);

    return () => {
      cancelled = true;
      playerRef.current = null;
      player?.destroy?.();
    };
  }, [youtubeVideoId, initialWatchedSeconds, saveProgress]);

  useEffect(() => {
    if (!youtubeVideoId) return;
    const timer = window.setInterval(() => {
      const player = playerRef.current;
      if (!player) return;
      const time = player.getCurrentTime() || 0;
      const total = player.getDuration() || 0;
      setCurrent(time);
      setDuration(total);
      if (playing && time - saveAtRef.current >= 15) {
        saveAtRef.current = time;
        const complete = total > 0 && time / total >= 0.9;
        if (complete) {
          completedSentRef.current = true;
          notifyLessonCompleted(lessonId);
        }
        if (trackProgress) void updateLessonProgress(lessonId, Math.floor(time), complete);
      }
      if (!completedSentRef.current && total > 0 && time / total >= 0.9) {
        completedSentRef.current = true;
        notifyLessonCompleted(lessonId);
        if (trackProgress) void updateLessonProgress(lessonId, Math.floor(time), true);
      }
    }, 500);
    return () => window.clearInterval(timer);
  }, [lessonId, playing, trackProgress, youtubeVideoId]);

  useEffect(() => {
    const handler = () => setFullscreen(document.fullscreenElement === viewportRef.current);
    document.addEventListener("fullscreenchange", handler);
    return () => document.removeEventListener("fullscreenchange", handler);
  }, []);

  const clearControlsHideTimer = useCallback(() => {
    if (controlsHideTimerRef.current !== null) {
      window.clearTimeout(controlsHideTimerRef.current);
      controlsHideTimerRef.current = null;
    }
  }, []);

  const scheduleControlsHide = useCallback((delay = 2600) => {
    clearControlsHideTimer();
    controlsHideTimerRef.current = window.setTimeout(() => {
      setControlsVisible(false);
      setSettingsOpen(false);
    }, delay);
  }, [clearControlsHideTimer]);

  const revealControls = useCallback((delay = 2600) => {
    setControlsVisible(true);
    if (started) scheduleControlsHide(delay);
  }, [scheduleControlsHide, started]);

  useEffect(() => {
    if (!started) return;
    scheduleControlsHide();
    return clearControlsHideTimer;
  }, [started, scheduleControlsHide, clearControlsHideTimer]);

  useEffect(() => () => {
    clearControlsHideTimer();
    if (tapRef.current.timer) window.clearTimeout(tapRef.current.timer);
  }, [clearControlsHideTimer]);

  const flashFeedback = (kind: "play" | "pause" | "back" | "forward") => {
    setFeedback({ kind, token: Date.now() });
  };
  const playPause = () => {
    if (!playerRef.current || !ready) return;
    if (playing) {
      playerRef.current.pauseVideo();
      flashFeedback("pause");
    } else {
      if (!started && resumeAtRef.current > 3) {
        playerRef.current.seekTo(resumeAtRef.current, true);
        resumeAtRef.current = 0;
      }
      playerRef.current.playVideo();
      flashFeedback("play");
    }
    revealControls();
  };
  const seekBy = (delta: number) => {
    const player = playerRef.current;
    if (!player) return;
    const target = Math.max(0, Math.min(player.getDuration() || Number.MAX_SAFE_INTEGER, (player.getCurrentTime() || 0) + delta));
    player.seekTo(target, true);
    setCurrent(target);
    flashFeedback(delta < 0 ? "back" : "forward");
    revealControls();
  };
  const toggleMute = () => {
    const player = playerRef.current;
    if (!player) return;
    if (player.isMuted()) { player.unMute(); setMuted(false); } else { player.mute(); setMuted(true); }
  };
  const toggleFullscreen = async () => {
    const element = viewportRef.current;
    if (!element) return;
    if (document.fullscreenElement) await document.exitFullscreen(); else await element.requestFullscreen();
  };

  const keyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).tagName === "INPUT" || (event.target as HTMLElement).tagName === "SELECT") return;
    revealControls();
    const key = event.key.toLowerCase();
    if ([" ", "k", "arrowleft", "arrowright", "j", "l", "m", "f", "arrowup", "arrowdown"].includes(key)) event.preventDefault();
    if (key === " " || key === "k") playPause();
    else if (key === "arrowleft") seekBy(-5);
    else if (key === "arrowright") seekBy(5);
    else if (key === "j") seekBy(-10);
    else if (key === "l") seekBy(10);
    else if (key === "m") toggleMute();
    else if (key === "f") void toggleFullscreen();
    else if (key === "arrowup" || key === "arrowdown") {
      const next = Math.max(0, Math.min(100, volume + (key === "arrowup" ? 5 : -5)));
      playerRef.current?.setVolume(next); setVolume(next); if (next > 0) { playerRef.current?.unMute(); setMuted(false); }
    }
  };

  const onPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!youtubeVideoId || !started) return;
    revealControls();
    const now = Date.now();
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - rect.left;
    if (now - tapRef.current.at < 320) {
      if (tapRef.current.timer) window.clearTimeout(tapRef.current.timer);
      tapRef.current.timer = null;
      if (x < rect.width * 0.4) seekBy(-10);
      else if (x > rect.width * 0.6) seekBy(10);
      tapRef.current.at = 0;
      return;
    }
    tapRef.current.at = now;
    tapRef.current.timer = window.setTimeout(() => {
      tapRef.current.timer = null;
      tapRef.current.at = 0;
      playPause();
    }, 260);
  };

  const percent = duration > 0 ? Math.min(100, (current / duration) * 100) : 0;

  return (
    <div
      ref={viewportRef}
      tabIndex={0}
      onKeyDown={keyDown}
      onPointerEnter={() => revealControls()}
      onPointerMove={() => revealControls()}
      onPointerDown={() => revealControls()}
      onPointerLeave={() => scheduleControlsHide(700)}
      onPointerUp={onPointerUp}
      className="lesson-player-surface group relative aspect-video w-full overflow-hidden rounded-2xl bg-slate-950 shadow-xl outline-none ring-offset-background focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 sm:rounded-3xl"
    >
      {youtubeVideoId && (
        <div
          className="pointer-events-none absolute inset-x-0"
          style={{ top: "-130%", height: "360%" }}
          aria-hidden="true"
        >
          <div ref={hostRef} className="size-full" />
        </div>
      )}

      {(!started || !youtubeVideoId) && (
        <div className="absolute inset-0 z-10 grid place-items-center bg-gradient-to-br from-background via-card to-muted p-4 text-center text-foreground sm:p-6">
          <div className="w-full max-w-xl">
            <Image src="/brand/logo.svg" alt="Ghasham" width={160} height={72} className="mx-auto h-12 w-auto object-contain sm:h-16 md:h-20" priority />
            <p className="mt-2 line-clamp-2 text-base font-black sm:mt-4 sm:text-2xl">{curriculumName}</p>
            <p className="mt-1 line-clamp-2 text-xs font-bold text-muted-foreground sm:mt-2 sm:text-base">{sectionName}: {lessonName}</p>
            {youtubeVideoId ? (
              <button type="button" disabled={!ready} onClick={playPause} className="mx-auto mt-3 grid size-12 cursor-pointer place-items-center rounded-full bg-brand text-white shadow-lg hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50 sm:mt-6 sm:size-16">
                <Play className="size-5 fill-current sm:size-7" />
              </button>
            ) : (
              <div className="mx-auto mt-4 max-w-xs rounded-2xl border border-dashed border-border bg-background/70 p-3 sm:mt-6 sm:p-4">
                <p className="font-black">{t("videoUnavailable")}</p>
              </div>
            )}
          </div>
        </div>
      )}

      {youtubeVideoId && started && (
        <>
          <div className={`absolute inset-0 z-20 bg-gradient-to-t from-black/75 via-transparent to-black/10 transition-opacity duration-200 ${controlsVisible ? "opacity-100" : "pointer-events-none opacity-0"}`} />
          <div
            className={`absolute inset-x-0 bottom-0 z-30 p-3 transition duration-200 sm:p-4 ${controlsVisible ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-3 opacity-0"}`}
            onPointerDown={(event) => { event.stopPropagation(); revealControls(); }}
            onPointerUp={(event) => { event.stopPropagation(); revealControls(); }}
          >
            <input
              aria-label={t("progress")}
              dir="ltr"
              type="range"
              min={0}
              max={duration || 1}
              step={0.1}
              value={current}
              onChange={(event) => {
                const next = Number(event.target.value);
                playerRef.current?.seekTo(next, true);
                setCurrent(next);
              }}
              className="lesson-range w-full"
              style={{ "--lesson-progress": `${percent}%` } as React.CSSProperties}
            />
            <div dir="ltr" className="relative mt-2 flex items-center gap-1.5 text-white sm:gap-2">
              <button type="button" onClick={playPause} className="player-control" aria-label={playing ? t("pause") : t("play")}>{playing ? <Pause className="size-5 fill-current" /> : <Play className="size-5 fill-current" />}</button>
              <button type="button" onClick={() => seekBy(-10)} className="player-control hidden sm:grid" aria-label={t("rewind10")}><RotateCcw className="size-4.5" /></button>
              <button type="button" onClick={() => seekBy(10)} className="player-control hidden sm:grid" aria-label={t("forward10")}><RotateCw className="size-4.5" /></button>
              <span dir="ltr" className="min-w-24 text-center text-xs font-bold tabular-nums sm:min-w-28">{formatTime(current)} / {formatTime(duration)}</span>
              <span className="flex-1" />
              <button
                type="button"
                onClick={() => { setSettingsOpen((value) => !value); revealControls(); }}
                className="player-control"
                aria-label={t("settings")}
                aria-expanded={settingsOpen}
              >
                <Settings className="size-5" />
              </button>
              {settingsOpen && (
                <div
                  dir="rtl"
                  className="absolute bottom-11 right-0 z-50 w-64 rounded-xl border border-white/15 bg-slate-950/95 p-3 text-white shadow-2xl backdrop-blur-md"
                  onPointerUp={(event) => event.stopPropagation()}
                >
                  <div className="space-y-4">
                    <div>
                      <div className="mb-2 flex items-center justify-between gap-3 text-xs font-bold">
                        <span>{t("volume")}</span>
                        <button type="button" onClick={toggleMute} className="grid size-8 cursor-pointer place-items-center rounded-lg hover:bg-white/10" aria-label={muted ? t("unmute") : t("mute")}>
                          {muted || volume === 0 ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
                        </button>
                      </div>
                      <input
                        dir="ltr"
                        type="range"
                        min={0}
                        max={100}
                        value={muted ? 0 : volume}
                        onChange={(event) => {
                          const next = Number(event.target.value);
                          setVolume(next);
                          playerRef.current?.setVolume(next);
                          if (next > 0) { playerRef.current?.unMute(); setMuted(false); }
                        }}
                        className="w-full cursor-pointer accent-white"
                        aria-label={t("volume")}
                      />
                    </div>
                    <label className="grid gap-2 text-xs font-bold">
                      {t("speed")}
                      <SelectMenu<string>
                        value={String(rate)}
                        onValueChange={(value) => { const next = Number(value); setRate(next); playerRef.current?.setPlaybackRate(next); }}
                        options={[0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map((value) => ({ value: String(value), label: `${value}x` }))}
                        ariaLabel={t("speed")}
                        className="h-9 min-h-9 w-full border-white/15 bg-white/10 text-xs font-black text-white hover:bg-white/15"
                      />
                    </label>
                  </div>
                </div>
              )}
              <button type="button" onClick={() => void toggleFullscreen()} className="player-control" aria-label={fullscreen ? t("exitFullscreen") : t("fullscreen")}>{fullscreen ? <Minimize className="size-5" /> : <Maximize className="size-5" />}</button>
            </div>
          </div>
          {feedback && (
            <div className="pointer-events-none absolute inset-0 z-40 grid place-items-center">
              <span key={feedback.token} className="lesson-player-feedback grid size-16 place-items-center rounded-full bg-black/60 text-white shadow-xl backdrop-blur-sm">
                {feedback.kind === "play" && <Play className="size-7 fill-current" />}
                {feedback.kind === "pause" && <Pause className="size-7 fill-current" />}
                {feedback.kind === "back" && <span className="text-sm font-black">−10</span>}
                {feedback.kind === "forward" && <span className="text-sm font-black">+10</span>}
              </span>
            </div>
          )}
        </>
      )}
    </div>
  );
}
