import type { ReactNode } from "react";
import LatexText from "@/components/math/LatexText";
import { parseQuestionContent, type QuestionInlineNode } from "@/features/question-content/model/content";
import { cn } from "@/lib/utils";

/** Shared renderer for question and answer content, including lists, math, and images. */
function renderNodes(nodes: QuestionInlineNode[], keyPrefix: string, assetUrls?: Record<string, string>, inline = false): ReactNode[] {
  return nodes.map((node, index) => {
    const key = `${keyPrefix}-${index}`;
    if (node.type === "text") {
      let text: ReactNode = node.value;
      if (node.marks?.includes("bold")) text = <strong>{text}</strong>;
      if (node.marks?.includes("italic")) text = <em>{text}</em>;
      if (node.marks?.includes("underline")) text = <u>{text}</u>;
      if (node.marks?.includes("subscript")) text = <sub>{text}</sub>;
      if (node.marks?.includes("superscript")) text = <sup>{text}</sup>;
      return <span key={key}>{text}</span>;
    }
    if (node.type === "math") return <LatexText key={key} text={node.display ? `\\[${node.source}\\]` : `\\(${node.source}\\)`} />;
    if (node.type === "image") {
      const src = assetUrls?.[node.assetId] ?? `/api/practice-question-assets/${encodeURIComponent(node.assetId)}`;
      return (
        // The source is built from a validated local asset ID; external URLs are never read from question content.
        // eslint-disable-next-line @next/next/no-img-element
        <img key={key} src={src} alt={node.alt ?? ""} className={cn(node.display ? "my-2 block h-auto max-h-72 max-w-full object-contain" : "inline-block h-[1.35em] max-w-[min(40vw,16rem)] rounded-sm bg-white p-0.5 align-[-0.2em] object-contain")} loading="lazy" />
      );
    }
    if (node.type === "table") return <div key={key} className="my-3 max-w-full overflow-x-auto"><table className="w-full border-collapse text-start"><tbody>{node.rows.map((row, rowIndex) => <tr key={`${key}-r${rowIndex}`}>{row.cells.map((cell, cellIndex) => {
      const Cell = cell.header ? "th" : "td";
      return <Cell key={`${key}-c${cellIndex}`} className={cn("min-w-16 border border-border px-2 py-1 align-top", cell.header && "bg-muted/50 font-bold")}>{renderNodes(cell.content, `${key}-${rowIndex}-${cellIndex}`, assetUrls, true)}</Cell>;
    })}</tr>)}</tbody></table></div>;
    const List = node.ordered ? "ol" : "ul";
    if (inline) return <span key={key} className="my-1 block">{node.items.map((item, itemIndex) => <span key={`${key}-${itemIndex}`} className="block"><span className="me-2 font-black" aria-hidden="true">{node.ordered ? `${itemIndex + 1}.` : "•"}</span>{renderNodes(item, `${key}-${itemIndex}`, assetUrls, true)}</span>)}</span>;
    return <List key={key} style={{ listStyleType: node.ordered ? "decimal" : "disc" }} className={cn(node.ordered ? "list-decimal" : "list-disc", "my-2 space-y-1 ps-6")}>{node.items.map((item, itemIndex) => <li key={`${key}-${itemIndex}`}>{renderNodes(item, `${key}-${itemIndex}`, assetUrls)}</li>)}</List>;
  });
}

export function QuestionContent({ content, fallbackText, className, inline = false, assetUrls }: { content?: unknown; fallbackText: string; className?: string; inline?: boolean; assetUrls?: Record<string, string> }) {
  const document = parseQuestionContent(content);
  if (!document) return <LatexText text={fallbackText} className={className} />;
  const contentNodes = renderNodes(document.nodes, "content", assetUrls, inline);
  return inline ? <span className={cn("whitespace-pre-wrap text-start", className)} dir="rtl">{contentNodes}</span> : <div className={cn("whitespace-pre-wrap text-start", className)} dir="rtl">{contentNodes}</div>;
}
