"use client";

import { useMemo } from "react";

type Piece = {
  id: string;
  side: "start" | "end";
  x: string;
  y: string;
  rotate: string;
  delay: string;
  duration: string;
};

function createPieces(side: "start" | "end", total: number): Piece[] {
  return Array.from({ length: total }, (_, index) => {
    const horizontal = 34 + ((index * 11) % 46);
    const vertical = 70 + ((index * 17) % 62);
    return {
      id: `${side}-${index}`,
      side,
      x: `${side === "start" ? horizontal : -horizontal}px`,
      y: `${vertical}vh`,
      rotate: `${side === "start" ? 180 + index * 19 : -(180 + index * 19)}deg`,
      delay: `${(index % 8) * 42}ms`,
      duration: `${900 + (index % 7) * 90}ms`,
    };
  });
}

export default function CornerConfetti() {
  const pieces = useMemo(
    () => [...createPieces("start", 22), ...createPieces("end", 22)],
    [],
  );

  return (
    <div className="pointer-events-none fixed inset-0 z-[380] overflow-hidden" aria-hidden="true">
      <div className="corner-confetti-emitter corner-confetti-emitter-start">
        {pieces
          .filter((piece) => piece.side === "start")
          .map((piece) => (
            <span
              key={piece.id}
              className="corner-confetti-piece"
              style={{
                animationDelay: piece.delay,
                animationDuration: piece.duration,
                ["--confetti-x" as string]: piece.x,
                ["--confetti-y" as string]: piece.y,
                ["--confetti-rotate" as string]: piece.rotate,
              }}
            />
          ))}
      </div>
      <div className="corner-confetti-emitter corner-confetti-emitter-end">
        {pieces
          .filter((piece) => piece.side === "end")
          .map((piece) => (
            <span
              key={piece.id}
              className="corner-confetti-piece"
              style={{
                animationDelay: piece.delay,
                animationDuration: piece.duration,
                ["--confetti-x" as string]: piece.x,
                ["--confetti-y" as string]: piece.y,
                ["--confetti-rotate" as string]: piece.rotate,
              }}
            />
          ))}
      </div>
    </div>
  );
}
