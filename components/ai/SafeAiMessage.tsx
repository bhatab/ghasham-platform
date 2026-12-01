"use client";

import { Fragment, type ReactNode, useEffect, useMemo, useState } from "react";

import LatexText from "@/components/math/LatexText";
import { cn } from "@/lib/utils";

type InlinePart = { type: "text" | "bold" | "code"; value: string };

function parseInline(line: string): InlinePart[] {
  const parts: InlinePart[] = [];
  const pattern = /(\*\*[^*\n]+\*\*|`[^`\n]+`)/g;
  let cursor = 0;
  for (const match of line.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > cursor) parts.push({ type: "text", value: line.slice(cursor, index) });
    const token = match[0];
    if (token.startsWith("**")) parts.push({ type: "bold", value: token.slice(2, -2) });
    else parts.push({ type: "code", value: token.slice(1, -1) });
    cursor = index + token.length;
  }
  if (cursor < line.length) parts.push({ type: "text", value: line.slice(cursor) });
  return parts.length ? parts : [{ type: "text", value: line }];
}

function InlineMarkdown({ text, trailing }: { text: string; trailing?: ReactNode }) {
  return (
    <>
      {parseInline(text).map((part, index) => {
        if (part.type === "bold") {
          return <strong key={index} className="font-black"><LatexText text={part.value} /></strong>;
        }
        if (part.type === "code") {
          return <code key={index} dir="ltr" className="rounded bg-muted px-1 py-0.5 font-mono text-[0.9em]">{part.value}</code>;
        }
        return <Fragment key={index}><LatexText text={part.value} /></Fragment>;
      })}
      {trailing}
    </>
  );
}

export function SafeAiMessage({ text, className, trailing }: { text: string; className?: string; trailing?: ReactNode }) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const lastContentLine = lines.findLastIndex((line) => line.trim().length > 0);
  const blocks: ReactNode[] = [];
  let list: Array<{ text: string; trailing?: ReactNode }> = [];

  const flushList = () => {
    if (!list.length) return;
    const items = list;
    list = [];
    blocks.push(
      <ul key={`list-${blocks.length}`} className="my-1.5 list-disc space-y-1 ps-5">
        {items.map((item, index) => <li key={index}><InlineMarkdown text={item.text} trailing={item.trailing} /></li>)}
      </ul>,
    );
  };

  lines.forEach((rawLine, lineIndex) => {
    const line = rawLine.trimEnd();
    const bullet = line.match(/^\s*[-*]\s+(.+)$/);
    if (bullet) {
      list.push({ text: bullet[1], trailing: lineIndex === lastContentLine ? trailing : undefined });
      return;
    }
    flushList();
    if (!line.trim()) {
      blocks.push(<div key={`space-${blocks.length}`} className="h-1" aria-hidden="true" />);
      return;
    }
    blocks.push(<p key={`p-${blocks.length}`} className="my-1"><InlineMarkdown text={line} trailing={lineIndex === lastContentLine ? trailing : undefined} /></p>);
  });
  flushList();

  return <div className={cn("min-w-0 break-words", className)}>{blocks}</div>;
}

/**
 * A lightweight type-on animation for fresh AI replies. It intentionally does
 * not stream hidden reasoning; it only reveals the final server-approved text.
 */
export function TypingSafeAiMessage({ text, className, onDone }: {
  text: string;
  className?: string;
  onDone?: () => void;
}) {
  const target = useMemo(() => text.trim(), [text]);
  const [visibleLength, setVisibleLength] = useState(0);

  useEffect(() => {
    if (!target) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const tick = () => {
      if (cancelled) return;
      setVisibleLength((current) => {
        if (current >= target.length) return current;
        const next = Math.min(target.length, current + (target.length > 420 ? 5 : target.length > 180 ? 3 : 2));
        if (next < target.length) timer = setTimeout(tick, 18);
        else onDone?.();
        return next;
      });
    };
    timer = setTimeout(tick, 55);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [target, onDone]);

  const done = visibleLength >= target.length;
  return (
    <div className="relative">
      <SafeAiMessage
        text={target.slice(0, visibleLength)}
        className={className}
        trailing={!done ? <span className="ms-0.5 inline-block h-4 w-0.5 animate-pulse rounded-full bg-current align-middle opacity-70" aria-hidden="true" /> : undefined}
      />
    </div>
  );
}
