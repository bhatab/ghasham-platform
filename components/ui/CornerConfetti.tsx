"use client";

import confetti from "canvas-confetti";
import { useEffect } from "react";

const COLORS = [
  "#2563eb",
  "#60a5fa",
  "#f59e0b",
  "#facc15",
  "#22c55e",
  "#a855f7",
  "#f43f5e",
];

let lastCelebrationAt = 0;

function fireCornerBurst(side: "left" | "right", particleCount: number, softer = false) {
  const fromLeft = side === "left";

  void confetti({
    particleCount,
    angle: fromLeft ? 45 : 135,
    spread: softer ? 64 : 52,
    startVelocity: softer ? 45 : 58,
    decay: 0.92,
    gravity: softer ? 0.86 : 0.94,
    ticks: 230,
    scalar: softer ? 0.9 : 1,
    drift: fromLeft ? 0.08 : -0.08,
    origin: {
      x: fromLeft ? 0.015 : 0.985,
      y: 0.975,
    },
    colors: COLORS,
    disableForReducedMotion: true,
    zIndex: 10000,
  });
}

export default function CornerConfetti() {
  useEffect(() => {
    // React Strict Mode can mount effects twice in development.
    // Keep one celebration per actual result-page appearance.
    const now = Date.now();
    if (now - lastCelebrationAt < 1_500) return;
    lastCelebrationAt = now;

    fireCornerBurst("left", 125);
    fireCornerBurst("right", 125);

    const secondBurst = window.setTimeout(() => {
      fireCornerBurst("left", 70, true);
      fireCornerBurst("right", 70, true);
    }, 150);

    return () => {
      window.clearTimeout(secondBurst);
    };
  }, []);

  return null;
}
