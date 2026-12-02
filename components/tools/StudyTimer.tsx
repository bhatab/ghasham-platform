"use client";

import { Coffee, Pause, Play, RotateCcw, SkipForward, TimerReset, Volume2, VolumeX, TreePine } from "lucide-react";
import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { useTranslations } from "next-intl";

type PresetKey = "pomodoro" | "focus" | "deep" | "custom";
type Phase = "focus" | "break";

type TimerState = {
  preset: PresetKey;
  phase: Phase;
  remainingSeconds: number;
  running: boolean;
  customFocusMinutes: number;
  customBreakMinutes: number;
  completedFocusSessions: number;
  focusedSeconds: number;
  soundEnabled: boolean;
  signalId: number;
};

type Action =
  | { type: "selectPreset"; preset: PresetKey }
  | { type: "setCustomFocus"; minutes: number }
  | { type: "setCustomBreak"; minutes: number }
  | { type: "toggle" }
  | { type: "reset" }
  | { type: "skip" }
  | { type: "tick" }
  | { type: "toggleSound" };

const presetDurations: Record<Exclude<PresetKey, "custom">, { focus: number; break: number }> = {
  pomodoro: { focus: 25, break: 5 },
  focus: { focus: 50, break: 10 },
  deep: { focus: 90, break: 15 },
};

const initialState: TimerState = {
  preset: "pomodoro",
  phase: "focus",
  remainingSeconds: 25 * 60,
  running: false,
  customFocusMinutes: 45,
  customBreakMinutes: 10,
  completedFocusSessions: 0,
  focusedSeconds: 0,
  soundEnabled: true,
  signalId: 0,
};

function clampMinutes(value: number, fallback: number) {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(180, Math.max(1, Math.round(value)));
}

function durationsFor(state: TimerState) {
  if (state.preset === "custom") {
    return { focus: state.customFocusMinutes, break: state.customBreakMinutes };
  }
  return presetDurations[state.preset];
}

function nextPhaseState(state: TimerState, countCompletedFocus: boolean): TimerState {
  const durations = durationsFor(state);
  const nextPhase: Phase = state.phase === "focus" ? "break" : "focus";
  return {
    ...state,
    phase: nextPhase,
    remainingSeconds: durations[nextPhase] * 60,
    running: state.running,
    completedFocusSessions: state.completedFocusSessions + (countCompletedFocus && state.phase === "focus" ? 1 : 0),
    signalId: state.signalId + 1,
  };
}

function reducer(state: TimerState, action: Action): TimerState {
  switch (action.type) {
    case "selectPreset": {
      const next = { ...state, preset: action.preset, phase: "focus" as const, running: false };
      return { ...next, remainingSeconds: durationsFor(next).focus * 60 };
    }
    case "setCustomFocus": {
      const minutes = clampMinutes(action.minutes, state.customFocusMinutes);
      return {
        ...state,
        customFocusMinutes: minutes,
        remainingSeconds: state.preset === "custom" && state.phase === "focus" && !state.running ? minutes * 60 : state.remainingSeconds,
      };
    }
    case "setCustomBreak": {
      const minutes = clampMinutes(action.minutes, state.customBreakMinutes);
      return {
        ...state,
        customBreakMinutes: minutes,
        remainingSeconds: state.preset === "custom" && state.phase === "break" && !state.running ? minutes * 60 : state.remainingSeconds,
      };
    }
    case "toggle":
      return { ...state, running: !state.running };
    case "reset": {
      const durations = durationsFor(state);
      return { ...state, remainingSeconds: durations[state.phase] * 60, running: false };
    }
    case "skip":
      return nextPhaseState(state, false);
    case "tick": {
      if (!state.running) return state;
      if (state.remainingSeconds > 1) {
        return {
          ...state,
          remainingSeconds: state.remainingSeconds - 1,
          focusedSeconds: state.focusedSeconds + (state.phase === "focus" ? 1 : 0),
        };
      }
      const credited = state.phase === "focus" ? state.focusedSeconds + 1 : state.focusedSeconds;
      return nextPhaseState({ ...state, remainingSeconds: 0, focusedSeconds: credited }, true);
    }
    case "toggleSound":
      return { ...state, soundEnabled: !state.soundEnabled };
    default:
      return state;
  }
}

function formatClock(totalSeconds: number) {
  const safe = Math.max(0, totalSeconds);
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

type StudyRecord = { date: string; minutes: number };
const HISTORY_KEY = "ghasham-study-history-v1";

function localDateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}


export default function StudyTimer() {
  const t = useTranslations("Tools.studyTimer");
  const [state, dispatch] = useReducer(reducer, initialState);
  const [showStats, setShowStats] = useState(false);
  const [history, setHistory] = useState<StudyRecord[]>([]);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const previousRounds = useRef(0);
  const durations = durationsFor(state);
  const phaseDurationSeconds = durations[state.phase] * 60;
  const progress = useMemo(() => {
    if (phaseDurationSeconds <= 0) return 0;
    return Math.min(100, Math.max(0, ((phaseDurationSeconds - state.remainingSeconds) / phaseDurationSeconds) * 100));
  }, [phaseDurationSeconds, state.remainingSeconds]);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      try {
        const saved: unknown = JSON.parse(window.localStorage.getItem(HISTORY_KEY) ?? "[]");
        if (Array.isArray(saved)) setHistory(saved.filter((item): item is StudyRecord => Boolean(item && typeof item.date === "string" && Number.isFinite(item.minutes))));
      } catch { /* A damaged local history does not affect timer use. */ }
      setHistoryLoaded(true);
    }, 0);
    return () => window.clearTimeout(handle);
  }, []);

  useEffect(() => {
    if (!historyLoaded) {
      previousRounds.current = state.completedFocusSessions;
      return;
    }
    if (state.completedFocusSessions > previousRounds.current) {
      const count = state.completedFocusSessions - previousRounds.current;
      setHistory((current) => {
        const next = [...current, ...Array.from({ length: count }, () => ({ date: localDateKey(new Date()), minutes: durations.focus }))].slice(-500);
        try { window.localStorage.setItem(HISTORY_KEY, JSON.stringify(next)); } catch { /* Storage may be unavailable or full. */ }
        return next;
      });
    }
    previousRounds.current = state.completedFocusSessions;
  }, [durations.focus, historyLoaded, state.completedFocusSessions]);

  const week = useMemo(() => {
    const days = Array.from({ length: 7 }, (_, offset) => {
      const date = new Date(); date.setDate(date.getDate() - (6 - offset));
      const key = localDateKey(date);
      const records = history.filter((item) => item.date === key);
      return { key, minutes: records.reduce((sum, item) => sum + item.minutes, 0), rounds: records.length };
    });
    return { days, minutes: days.reduce((sum, day) => sum + day.minutes, 0), rounds: days.reduce((sum, day) => sum + day.rounds, 0) };
  }, [history]);
  const trees = week.rounds;
  const todayKey = localDateKey(new Date());
  const todayRounds = history.filter((item) => item.date === todayKey).length;
  const streak = useMemo(() => {
    let days = 0;
    const date = new Date();
    for (let offset = 0; offset < 365; offset += 1) {
      const key = localDateKey(date);
      if (!history.some((item) => item.date === key)) break;
      days += 1;
      date.setDate(date.getDate() - 1);
    }
    return days;
  }, [history]);

  useEffect(() => {
    if (!state.running) return;
    const timer = window.setInterval(() => dispatch({ type: "tick" }), 1000);
    return () => window.clearInterval(timer);
  }, [state.running]);

  useEffect(() => {
    if (state.signalId === 0 || !state.soundEnabled) return;
    try {
      const AudioContextClass = window.AudioContext ?? (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextClass) return;
      const context = new AudioContextClass();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = 660;
      gain.gain.setValueAtTime(0.0001, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.14, context.currentTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.45);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + 0.48);
      oscillator.addEventListener("ended", () => void context.close(), { once: true });
    } catch {
      // The timer remains fully usable when browser audio is unavailable.
    }
  }, [state.signalId, state.soundEnabled]);

  const presets: Array<{ key: PresetKey; focus: number; break: number }> = [
    { key: "pomodoro", focus: 25, break: 5 },
    { key: "focus", focus: 50, break: 10 },
    { key: "deep", focus: 90, break: 15 },
    { key: "custom", focus: state.customFocusMinutes, break: state.customBreakMinutes },
  ];

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_330px]">
      <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
        <div className="border-b border-border p-4 sm:p-5">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {presets.map(({ key, focus, break: breakMinutes }) => {
              const active = state.preset === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => dispatch({ type: "selectPreset", preset: key })}
                  className={`min-h-20 rounded-2xl border px-4 py-3 text-start transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 ${active ? "border-brand bg-brand/10" : "border-border bg-background hover:border-brand/35"}`}
                >
                  <span className="block text-sm font-black">
                    {key === "custom" ? t("presets.custom") : t("presetMinutes", { focus, break: breakMinutes })}
                  </span>
                </button>
              );
            })}
          </div>

          {state.preset === "custom" && (
            <div className="mt-4 grid gap-3 rounded-2xl border border-border bg-background p-4 sm:grid-cols-2">
              <MinuteInput label={t("customFocus")} unit={t("minuteShort")} value={state.customFocusMinutes} onChange={(minutes) => dispatch({ type: "setCustomFocus", minutes })} />
              <MinuteInput label={t("customBreak")} unit={t("minuteShort")} value={state.customBreakMinutes} onChange={(minutes) => dispatch({ type: "setCustomBreak", minutes })} />
            </div>
          )}
        </div>

        <div className="p-5 sm:p-8">
          <div className="mx-auto max-w-2xl text-center">
            <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-brand/10 text-brand">
              {state.phase === "focus" ? <TimerReset className="size-6" /> : <Coffee className="size-6" />}
            </div>
            <p className="mt-4 text-sm font-black text-muted-foreground">{state.phase === "focus" ? t("focusPhase") : t("breakPhase")}</p>
            <p className="mt-2 text-6xl font-black tracking-tight tabular-nums sm:text-7xl" dir="ltr">{formatClock(state.remainingSeconds)}</p>
            <div className="mx-auto mt-6 h-2 max-w-xl overflow-hidden rounded-full bg-muted" aria-hidden="true">
              <div className="h-full rounded-full bg-brand transition-[width] duration-300" style={{ width: `${progress}%` }} />
            </div>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => dispatch({ type: "toggle" })}
                className="inline-flex min-h-11 min-w-36 items-center justify-center gap-2 rounded-xl bg-brand px-5 text-sm font-black text-white transition hover:bg-brand/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30"
              >
                {state.running ? <Pause className="size-4" /> : <Play className="size-4" />}
                {state.running ? t("pause") : t("start")}
              </button>
              <button type="button" onClick={() => dispatch({ type: "reset" })} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-4 text-sm font-black transition hover:bg-muted">
                <RotateCcw className="size-4" />{t("reset")}
              </button>
              <button type="button" onClick={() => dispatch({ type: "skip" })} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-4 text-sm font-black transition hover:bg-muted">
                <SkipForward className="size-4 rtl:rotate-180" />{t("skip")}
              </button>
            </div>
          </div>
        </div>
      </section>

      <aside className="grid h-max gap-4 lg:sticky lg:top-24">
        <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-black">{t("sessionTitle")}</h2>
            <button type="button" onClick={() => dispatch({ type: "toggleSound" })} aria-label={state.soundEnabled ? t("soundOff") : t("soundOn")} className="grid size-10 place-items-center rounded-xl border border-border text-muted-foreground transition hover:bg-muted hover:text-foreground">
              {state.soundEnabled ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
            </button>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <Stat label={t("focusedMinutes")} value={`${Math.floor(state.focusedSeconds / 60)} ${t("minuteUnit")}`} />
            <Stat label={t("completedSessions")} value={String(state.completedFocusSessions)} />
          </div>
        </section>
        <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
          <label className="flex cursor-pointer items-center gap-3 text-sm font-black"><input type="checkbox" checked={showStats} onChange={(event) => setShowStats(event.target.checked)} className="size-4 accent-[var(--brand)]" />{t("statsToggle")}</label>
          {showStats && <div className="mt-5 border-t border-border pt-4">
            <h2 className="font-black">{t("weeklyStats")}</h2>
            <div className="mt-3 grid grid-cols-2 gap-3"><Stat label={t("weeklyMinutes")} value={String(week.minutes)} /><Stat label={t("weeklyRounds")} value={String(week.rounds)} /></div>
            <div className="mt-4 flex h-24 items-end gap-1" aria-label={t("weeklyStats")}>{week.days.map((day) => <div key={day.key} title={`${day.key}: ${day.minutes}`} className="flex h-full flex-1 flex-col items-center justify-end gap-1"><div className="w-full min-h-1 rounded-t bg-brand" style={{ height: `${Math.max(4, week.minutes ? day.minutes / Math.max(...week.days.map((d) => d.minutes), 1) * 88 : 4)}%` }} /><span className="text-[9px] text-muted-foreground">{day.key.slice(8)}</span></div>)}</div>
            <div className="mt-5 overflow-hidden rounded-2xl border border-emerald-700/15 bg-gradient-to-b from-sky-100/70 via-emerald-100/60 to-emerald-700/10 p-4 dark:from-sky-950/30 dark:via-emerald-950/30 dark:to-emerald-800/20"><div className="flex items-start justify-between gap-3"><div><h3 className="flex items-center gap-2 text-sm font-black"><TreePine className="size-4 text-emerald-600" />{t("forestTitle")}</h3><p className="mt-1 text-xs text-muted-foreground">{t("forestSubtitle")}</p></div><span className="rounded-full bg-background/70 px-2.5 py-1 text-xs font-black">{streak} {t("streakDays")}</span></div><div className="mt-4 flex min-h-24 items-end justify-center gap-2 overflow-hidden rounded-xl bg-background/35 px-3 pt-3" aria-label={`${trees} ${t("trees")}`}>{Array.from({ length: Math.min(trees, 28) }, (_, index) => <div key={index} title={`${t("treeLabel")} ${index + 1}`} className="flex h-full flex-col items-center justify-end"><TreePine className={`${index % 3 === 0 ? "size-8" : "size-6"} text-emerald-700 dark:text-emerald-400`} /><span className="h-2 w-1 rounded-b bg-amber-800/60" /></div>)}{!trees && <p className="mb-6 text-xs text-muted-foreground">{t("forestEmpty")}</p>}</div><div className="mt-4 flex items-center justify-between text-xs"><span className="font-bold">{t("todayProgress")}</span><span className="tabular-nums text-muted-foreground">{todayRounds} / 4</span></div><div className="mt-2 h-2 overflow-hidden rounded-full bg-background/70"><div className="h-full rounded-full bg-emerald-600 transition-all" style={{ width: `${Math.min(100, todayRounds / 4 * 100)}%` }} /></div><p className="mt-2 text-xs font-bold text-emerald-800 dark:text-emerald-300">{trees} {t("trees")}</p></div>
            <p className="mt-3 text-[11px] text-muted-foreground">{t("localHistoryNote")}</p>
          </div>}
        </section>
      </aside>
    </div>
  );
}

function MinuteInput({ label, unit, value, onChange }: { label: string; unit: string; value: number; onChange: (value: number) => void }) {
  return (
    <label className="grid gap-1.5 text-xs font-black text-muted-foreground">
      {label}
      <div className="relative">
        <input
          type="number"
          min={1}
          max={180}
          value={value}
          onChange={(event) => onChange(Number(event.target.value))}
          className="h-11 w-full appearance-none rounded-xl border border-border bg-card pe-16 ps-3 text-base font-black text-foreground outline-none focus:border-brand [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        />
        <span className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-xs font-bold text-muted-foreground">{unit}</span>
      </div>
    </label>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-background p-3">
      <p className="text-[11px] font-black text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-black tabular-nums">{value}</p>
    </div>
  );
}
