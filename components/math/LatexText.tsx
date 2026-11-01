"use client";

import { Fragment, useMemo, useSyncExternalStore } from "react";

import { cn } from "@/lib/utils";

type Segment = { type: "text"; value: string } | { type: "math"; value: string; display: boolean };

type KatexApi = {
  renderToString: (source: string, options: {
    displayMode?: boolean;
    throwOnError?: boolean;
    strict?: "ignore" | "warn" | "error";
    output?: "html" | "mathml" | "htmlAndMathml";
  }) => string;
};

declare global {
  interface Window {
    katex?: KatexApi;
  }
}

function parseLatex(input: string): Segment[] {
  const result: Segment[] = [];
  let cursor = 0;

  while (cursor < input.length) {
    const candidates = [
      { open: "$$", close: "$$", display: true },
      { open: "\\[", close: "\\]", display: true },
      { open: "\\(", close: "\\)", display: false },
      { open: "$", close: "$", display: false },
    ]
      .map((item) => ({ ...item, index: input.indexOf(item.open, cursor) }))
      .filter((item) => item.index >= 0)
      .sort((a, b) => a.index - b.index || b.open.length - a.open.length);

    const next = candidates[0];
    if (!next) {
      result.push({ type: "text", value: input.slice(cursor) });
      break;
    }

    if (next.index > cursor) result.push({ type: "text", value: input.slice(cursor, next.index) });
    const contentStart = next.index + next.open.length;
    const closeIndex = input.indexOf(next.close, contentStart);
    if (closeIndex < 0) {
      result.push({ type: "text", value: input.slice(next.index) });
      break;
    }

    result.push({ type: "math", value: input.slice(contentStart, closeIndex), display: next.display });
    cursor = closeIndex + next.close.length;
  }

  return result.length ? result : [{ type: "text", value: input }];
}

export default function LatexText({ text, className }: { text: string; className?: string }) {
  const segments = useMemo(() => parseLatex(text), [text]);
  const katexReady = useSyncExternalStore(
    (onStoreChange) => {
      if (window.katex) return () => undefined;
      const timer = window.setInterval(() => {
        if (!window.katex) return;
        window.clearInterval(timer);
        onStoreChange();
      }, 50);
      const stop = window.setTimeout(() => window.clearInterval(timer), 10_000);
      return () => {
        window.clearInterval(timer);
        window.clearTimeout(stop);
      };
    },
    () => Boolean(window.katex),
    () => false,
  );

  return (
    <span className={cn("whitespace-pre-wrap", className)}>
      {segments.map((segment, index) => {
        if (segment.type === "text") return <Fragment key={index}>{segment.value}</Fragment>;
        if (!katexReady || !window.katex) {
          const wrapped = segment.display ? `$$${segment.value}$$` : `$${segment.value}$`;
          return <Fragment key={index}>{wrapped}</Fragment>;
        }
        const html = window.katex.renderToString(segment.value, {
          displayMode: segment.display,
          throwOnError: false,
          strict: "ignore",
          output: "htmlAndMathml",
        });
        return (
          <span
            key={index}
            dir="ltr"
            style={{ unicodeBidi: "isolate" }}
            className={segment.display ? "my-3 block overflow-x-auto py-1 text-left" : "inline-block align-middle"}
            dangerouslySetInnerHTML={{ __html: html }}
          />
        );
      })}
    </span>
  );
}
