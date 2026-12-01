"use client";

import { useEffect, useState } from "react";

type Viewport = { height: number; offsetTop: number };

/** Tracks the actually visible screen area, including the on-screen keyboard. */
export function useVisualViewport(enabled = true): Viewport {
  const [viewport, setViewport] = useState<Viewport>({ height: 0, offsetTop: 0 });

  useEffect(() => {
    if (!enabled) return;
    const visualViewport = window.visualViewport;
    const update = () => setViewport({
      height: Math.round(visualViewport?.height ?? window.innerHeight),
      offsetTop: Math.round(visualViewport?.offsetTop ?? 0),
    });
    update();
    visualViewport?.addEventListener("resize", update);
    visualViewport?.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    return () => {
      visualViewport?.removeEventListener("resize", update);
      visualViewport?.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [enabled]);

  return viewport;
}
