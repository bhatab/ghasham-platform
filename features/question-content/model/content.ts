/** Versioned, portable question text format. Existing string columns remain the
 * compatibility fallback while old questions and imports are migrated. */
export type QuestionInlineNode =
  | { type: "text"; value: string; marks?: Array<"bold" | "italic" | "underline" | "subscript" | "superscript"> }
  | { type: "math"; source: string; display?: boolean }
  | { type: "image"; assetId: string; alt?: string; display?: boolean }
  | { type: "list"; ordered: boolean; items: QuestionInlineNode[][] }
  | { type: "table"; rows: Array<{ cells: Array<{ content: QuestionInlineNode[]; header: boolean }> }> };

export type QuestionContentDocument = {
  version: 1;
  nodes: QuestionInlineNode[];
};

export function parseQuestionContent(value: unknown): QuestionContentDocument | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as { version?: unknown; nodes?: unknown };
  if (candidate.version !== 1 || !Array.isArray(candidate.nodes) || candidate.nodes.length > 500) return null;
  let totalNodes = 0;
  const allowedMarks = new Set(["bold", "italic", "underline", "subscript", "superscript"]);
  const parseNodes = (items: unknown[], depth: number): QuestionInlineNode[] | null => {
    if (depth > 4 || items.length > 500) return null;
    const nodes: QuestionInlineNode[] = [];
    for (const item of items) {
      totalNodes += 1;
      if (totalNodes > 2_000 || !item || typeof item !== "object") return null;
      const node = item as Record<string, unknown>;
      if (node.type === "text" && typeof node.value === "string" && node.value.length <= 20_000) {
        const marks = Array.isArray(node.marks) ? [...new Set(node.marks.filter((mark): mark is "bold" | "italic" | "underline" | "subscript" | "superscript" => typeof mark === "string" && allowedMarks.has(mark)))].slice(0, 5) : undefined;
        nodes.push({ type: "text", value: node.value, ...(marks?.length ? { marks } : {}) });
      } else if (node.type === "math" && typeof node.source === "string" && node.source.length <= 5_000) nodes.push({ type: "math", source: node.source, display: node.display === true });
      else if (node.type === "image" && typeof node.assetId === "string" && /^[a-zA-Z0-9_-]{1,191}$/.test(node.assetId)) {
        nodes.push({ type: "image", assetId: node.assetId, alt: typeof node.alt === "string" ? node.alt.slice(0, 300) : "", display: node.display === true });
      } else if (node.type === "list" && typeof node.ordered === "boolean" && Array.isArray(node.items) && node.items.length > 0 && node.items.length <= 100) {
        const listItems: QuestionInlineNode[][] = [];
        for (const listItem of node.items) {
          if (!Array.isArray(listItem)) return null;
          const parsed = parseNodes(listItem, depth + 1);
          if (!parsed) return null;
          listItems.push(parsed);
        }
        nodes.push({ type: "list", ordered: node.ordered, items: listItems });
      } else if (node.type === "table" && Array.isArray(node.rows) && node.rows.length > 0 && node.rows.length <= 100) {
        const rows: Array<{ cells: Array<{ content: QuestionInlineNode[]; header: boolean }> }> = [];
        let valid = true;
        for (const row of node.rows) {
          if (!row || typeof row !== "object" || !Array.isArray((row as { cells?: unknown }).cells) || !(row as { cells: unknown[] }).cells.length || (row as { cells: unknown[] }).cells.length > 20) { valid = false; break; }
          const cells: Array<{ content: QuestionInlineNode[]; header: boolean }> = [];
          for (const cell of (row as { cells: unknown[] }).cells) {
            if (!cell || typeof cell !== "object" || !Array.isArray((cell as { content?: unknown }).content)) { valid = false; break; }
            const content = parseNodes((cell as { content: unknown[] }).content, depth + 1);
            if (!content) { valid = false; break; }
            cells.push({ content, header: (cell as { header?: unknown }).header === true });
          }
          rows.push({ cells });
          if (!valid) break;
        }
        if (!valid) return null;
        nodes.push({ type: "table", rows });
      } else return null;
    }
    return nodes;
  };
  const nodes = parseNodes(candidate.nodes, 0);
  return nodes ? { version: 1, nodes } : null;
}

export function plainTextFromQuestionContent(value: unknown) {
  const content = parseQuestionContent(value);
  const plainText = (nodes: QuestionInlineNode[]): string => nodes.map((node): string => node.type === "text" ? node.value : node.type === "math" ? node.source : node.type === "image" ? node.alt ?? "" : node.type === "list" ? `${node.items.map((item, index) => `${node.ordered ? `${index + 1}.` : "•"} ${plainText(item)}`).join("\n")}\n` : `${node.rows.map((row) => row.cells.map((cell) => plainText(cell.content)).join("\t")).join("\n")}\n`).join("");
  return content ? plainText(content.nodes) : "";
}

export function questionContentFromText(value: string): QuestionContentDocument {
  const math = /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|(?<!\$)\$(?!\$)[^\n$]+(?<!\$)\$(?!\$))/g;
  const nodes: QuestionInlineNode[] = [];
  let cursor = 0;
  for (const match of value.matchAll(math)) {
    const token = match[0];
    const index = match.index ?? cursor;
    if (index > cursor) nodes.push({ type: "text", value: value.slice(cursor, index) });
    const display = token.startsWith("$$") || token.startsWith("\\[");
    const source = display ? token.slice(2, -2) : token.startsWith("\\(") ? token.slice(2, -2) : token.slice(1, -1);
    nodes.push({ type: "math", source, display });
    cursor = index + token.length;
  }
  if (cursor < value.length || !nodes.length) nodes.push({ type: "text", value: value.slice(cursor) });
  return { version: 1, nodes };
}

export function questionContentAssetIds(value: unknown): string[] {
  const document = parseQuestionContent(value);
  if (!document) return [];
  const collect = (nodes: QuestionInlineNode[]): string[] => nodes.flatMap((node) => node.type === "image" ? [node.assetId] : node.type === "list" ? node.items.flatMap(collect) : node.type === "table" ? node.rows.flatMap((row) => row.cells.flatMap((cell) => collect(cell.content))) : []);
  return collect(document.nodes);
}

export function replaceQuestionContentAssetIds(value: QuestionContentDocument, replacements: Map<string, string>): QuestionContentDocument {
  const parsed = parseQuestionContent(value);
  if (!parsed) throw new Error("INVALID_QUESTION_CONTENT");
  return {
    version: 1,
    nodes: parsed.nodes.map((node) => node.type === "image" && replacements.has(node.assetId)
      ? { ...node, assetId: replacements.get(node.assetId)! }
      : node.type === "list" ? { ...node, items: node.items.map((item) => replaceNodes(item, replacements)) }
      : node.type === "table" ? { ...node, rows: node.rows.map((row) => ({ cells: row.cells.map((cell) => ({ ...cell, content: replaceNodes(cell.content, replacements) })) })) }
      : node),
  } satisfies QuestionContentDocument;
}

function replaceNodes(nodes: QuestionInlineNode[], replacements: Map<string, string>): QuestionInlineNode[] {
  return nodes.map((node) => node.type === "image" && replacements.has(node.assetId)
    ? { ...node, assetId: replacements.get(node.assetId)! }
    : node.type === "list" ? { ...node, items: node.items.map((item) => replaceNodes(item, replacements)) }
    : node.type === "table" ? { ...node, rows: node.rows.map((row) => ({ cells: row.cells.map((cell) => ({ ...cell, content: replaceNodes(cell.content, replacements) })) })) }
    : node);
}
