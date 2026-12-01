"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ClipboardEvent, type DragEvent, type ReactNode } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import type { JSONContent } from "@tiptap/core";
import { Node } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import Mathematics from "@tiptap/extension-mathematics";
import Image from "@tiptap/extension-image";
import TextAlign from "@tiptap/extension-text-align";
import Placeholder from "@tiptap/extension-placeholder";
import TiptapSubscript from "@tiptap/extension-subscript";
import TiptapSuperscript from "@tiptap/extension-superscript";
import "katex/dist/katex.min.css";
import { AlignLeft, AlignRight, Bold, ImagePlus, Italic, List, ListOrdered, Redo2, Sigma, Subscript, Superscript, Table as TableIcon, Underline, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { QuestionContent } from "@/components/questions/QuestionContent";
import { parseQuestionContent, plainTextFromQuestionContent, questionContentFromText, type QuestionContentDocument, type QuestionInlineNode } from "@/features/question-content/model/content";

type LocalAsset = { id: string; file: File; url: string };
type MathFieldElement = HTMLElement & { value: string; mathVirtualKeyboardPolicy: "auto" | "manual" | "sandboxed"; insert: (value: string, options?: { insertionMode?: string; focus?: boolean; selectionMode?: "placeholder" | "after" | "before" | "item" }) => void };
const maxImageBytes = 8 * 1024 * 1024;
const imageTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

const QuestionImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      assetId: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-asset-id"),
        renderHTML: (attributes) => attributes.assetId ? { "data-asset-id": attributes.assetId } : {},
      },
    };
  },
  parseHTML() { return [{ tag: "img[data-asset-id]" }]; },
}).configure({ inline: true, allowBase64: false, HTMLAttributes: { class: "inline-block h-[1.35em] max-w-40 rounded-sm bg-white p-0.5 align-[-.2em] object-contain" } });

const QuestionTable = Node.create({ name: "table", group: "block", content: "tableRow+", isolating: true, parseHTML: () => [{ tag: "table" }], renderHTML: () => ["table", { class: "question-content-table" }, ["tbody", 0]] });
const QuestionTableRow = Node.create({ name: "tableRow", content: "(tableCell|tableHeader)+", parseHTML: () => [{ tag: "tr" }], renderHTML: () => ["tr", 0] });
const QuestionTableCell = Node.create({ name: "tableCell", content: "block+", parseHTML: () => [{ tag: "td" }], renderHTML: () => ["td", { class: "border border-border px-2 py-1 align-top" }, 0] });
const QuestionTableHeader = Node.create({ name: "tableHeader", content: "block+", parseHTML: () => [{ tag: "th" }], renderHTML: () => ["th", { class: "border border-border bg-muted/50 px-2 py-1 text-start font-bold align-top" }, 0] });

function escapeLatex(value: string) { return value.replace(/[{}]/g, (character) => `\\${character}`); }
function mathMlToLatex(element: Element): string {
  const name = element.localName.toLowerCase();
  const children = Array.from(element.children);
  const child = (index: number) => children[index] ? mathMlToLatex(children[index]) : "";
  const all = () => children.map(mathMlToLatex).join("");
  const text = element.textContent?.trim() ?? "";
  if (name === "semantics") {
    // Office includes a presentation tree and a plain-text annotation in one
    // MathML node. Converting both duplicates the equation in the question.
    const presentation = children.find((node) => !["annotation", "annotation-xml"].includes(node.localName.toLowerCase()));
    return presentation ? mathMlToLatex(presentation) : text;
  }
  if (["math", "mrow", "mstyle", "merror", "mpadded", "mphantom"].includes(name)) return all();
  if (["mi", "mn", "mtext"].includes(name)) return name === "mtext" ? `\\text{${escapeLatex(text)}}` : text;
  if (name === "mo") return ({ "−": "-", "×": "\\times ", "÷": "\\div ", "≤": "\\leq ", "≥": "\\geq ", "≠": "\\ne ", "π": "\\pi ", "∞": "\\infty ", "∑": "\\sum ", "∫": "\\int ", "√": "\\sqrt{}", "→": "\\to ", "⇌": "\\rightleftharpoons " } as Record<string, string>)[text] ?? text;
  if (name === "mfrac") return `\\frac{${child(0)}}{${child(1)}}`;
  if (name === "msup") return `{${child(0)}}^{${child(1)}}`;
  if (name === "msub") return `{${child(0)}}_{${child(1)}}`;
  if (name === "msubsup") return `{${child(0)}}_{${child(1)}}^{${child(2)}}`;
  if (name === "msqrt") return `\\sqrt{${all()}}`;
  if (name === "mroot") return `\\sqrt[${child(1)}]{${child(0)}}`;
  if (name === "mfenced") { const open = element.getAttribute("open") ?? "("; const close = element.getAttribute("close") ?? ")"; return `\\left${open}${all()}\\right${close}`; }
  if (name === "mtable") return `\\begin{matrix}${children.map((row) => Array.from(row.children).map(mathMlToLatex).join(" & ")).join(" \\\\ ")}\\end{matrix}`;
  if (name === "mover") return `\\overset{${child(1)}}{${child(0)}}`;
  if (name === "munder") return `\\underset{${child(1)}}{${child(0)}}`;
  return all() || text;
}
function ommlToLatex(element: Element): string {
  const name = element.localName.split(":").at(-1)?.toLowerCase() ?? "";
  const children = Array.from(element.children);
  const findChild = (tag: string) => children.find((node) => node.localName.split(":").at(-1)?.toLowerCase() === tag);
  const all = () => children.map(ommlToLatex).join("");
  switch (name) {
    case "omath": case "omathpara": case "e": case "num": case "den": case "fname": case "r": case "t": return name === "t" ? element.textContent ?? "" : all();
    case "f": return `\\frac{${ommlToLatex(findChild("num") ?? element)}}{${ommlToLatex(findChild("den") ?? element)}}`;
    case "ssup": return `{${ommlToLatex(findChild("e") ?? element)}}^{${ommlToLatex(findChild("sup") ?? element)}}`;
    case "ssub": return `{${ommlToLatex(findChild("e") ?? element)}}_{${ommlToLatex(findChild("sub") ?? element)}}`;
    case "ssubsup": return `{${ommlToLatex(findChild("e") ?? element)}}_{${ommlToLatex(findChild("sub") ?? element)}}^{${ommlToLatex(findChild("sup") ?? element)}}`;
    case "rad": return `\\sqrt{${ommlToLatex(findChild("e") ?? element)}}`;
    case "d": { const valueOf = (tag: string) => Array.from(element.querySelectorAll("*")).find((node) => node.localName.split(":").at(-1)?.toLowerCase() === tag)?.getAttribute("m:val") ?? Array.from(element.querySelectorAll("*")).find((node) => node.localName.split(":").at(-1)?.toLowerCase() === tag)?.getAttribute("val"); const begin = valueOf("begchr") ?? "("; const end = valueOf("endchr") ?? ")"; return `\\left${begin}${ommlToLatex(children.find((node) => node.localName.split(":").at(-1)?.toLowerCase() === "e") ?? element)}\\right${end}`; }
    case "func": return `${ommlToLatex(findChild("fname") ?? element)}\\left(${ommlToLatex(findChild("e") ?? element)}\\right)`;
    case "nary": { const chrNode = Array.from(element.querySelectorAll("*")).find((node) => node.localName.split(":").at(-1)?.toLowerCase() === "chr"); const chr = chrNode?.getAttribute("m:val") ?? chrNode?.getAttribute("val") ?? "∑"; const symbol = ({ "∑": "\\sum", "∏": "\\prod", "∫": "\\int", "⋃": "\\bigcup", "⋂": "\\bigcap" } as Record<string, string>)[chr] ?? chr; return `${symbol}_{${ommlToLatex(children.find((node) => node.localName.split(":").at(-1)?.toLowerCase() === "sub") ?? element)}}^{${ommlToLatex(children.find((node) => node.localName.split(":").at(-1)?.toLowerCase() === "sup") ?? element)}}${ommlToLatex(children.find((node) => node.localName.split(":").at(-1)?.toLowerCase() === "e") ?? element)}`; }
    case "mr": return children.filter((node) => node.localName.split(":").at(-1)?.toLowerCase() === "e").map(ommlToLatex).join(" & ");
    case "m": { const rows = children.filter((node) => node.localName.split(":").at(-1)?.toLowerCase() === "mr"); return `\\begin{matrix}${rows.map(ommlToLatex).join(" \\\\ ")}\\end{matrix}`; }
    default: return all() || element.textContent?.trim() || "";
  }
}

function markNames(marks: JSONContent["marks"]): NonNullable<Extract<QuestionInlineNode, { type: "text" }>["marks"]> {
  return (marks ?? []).flatMap((mark) => {
    const allowed = ["bold", "italic", "underline", "subscript", "superscript"] as const;
    return allowed.includes(mark.type as (typeof allowed)[number]) ? [mark.type as (typeof allowed)[number]] : [];
  });
}

function contentToEditor(doc: QuestionContentDocument): JSONContent {
  const inline = (nodes: QuestionInlineNode[]): JSONContent[] => nodes.flatMap((node): JSONContent[] => {
    if (node.type === "text") {
      const pieces = node.value.split("\n");
      return pieces.flatMap((piece, index) => [
        ...(piece ? [{ type: "text", text: piece, ...(node.marks?.length ? { marks: node.marks.map((type) => ({ type })) } : {}) } as JSONContent] : []),
        ...(index < pieces.length - 1 ? [{ type: "hardBreak" } as JSONContent] : []),
      ]);
    }
    if (node.type === "math") return node.display ? [{ type: "blockMath", attrs: { latex: node.source } }] : [{ type: "inlineMath", attrs: { latex: node.source } }];
    if (node.type === "image") return [{ type: "image", attrs: { src: `/api/practice-question-assets/${encodeURIComponent(node.assetId)}`, alt: node.alt ?? "", assetId: node.assetId } }];
    if (node.type === "list") return [{ type: node.ordered ? "orderedList" : "bulletList", content: node.items.map((item) => ({ type: "listItem", content: blocks(item) })) }];
    return [{ type: "table", content: node.rows.map((row) => ({ type: "tableRow", content: row.cells.map((cell) => ({ type: cell.header ? "tableHeader" : "tableCell", content: blocks(cell.content) })) })) }];
  });
  const blocks = (nodes: QuestionInlineNode[]): JSONContent[] => {
    const result: JSONContent[] = [];
    let run: QuestionInlineNode[] = [];
    const flush = () => { if (run.length) { result.push({ type: "paragraph", content: inline(run) }); run = []; } };
    for (const node of nodes) {
      if (node.type === "list" || node.type === "table" || (node.type === "math" && node.display)) {
        flush();
        if (node.type === "list") result.push({ type: node.ordered ? "orderedList" : "bulletList", content: node.items.map((item) => ({ type: "listItem", content: blocks(item) })) });
        else if (node.type === "table") result.push({ type: "table", content: node.rows.map((row) => ({ type: "tableRow", content: row.cells.map((cell) => ({ type: cell.header ? "tableHeader" : "tableCell", content: blocks(cell.content) })) })) });
        else result.push({ type: "blockMath", attrs: { latex: node.source } });
      } else run.push(node);
    }
    flush();
    return result.length ? result : [{ type: "paragraph" }];
  };
  const content = blocks(doc.nodes);
  return { type: "doc", content };
}

function editorToContent(value: JSONContent): QuestionContentDocument {
  const inline = (nodes: JSONContent[] = []): QuestionInlineNode[] => nodes.flatMap((node): QuestionInlineNode[] => {
    if (node.type === "text") return [{ type: "text", value: node.text ?? "", ...(markNames(node.marks).length ? { marks: markNames(node.marks) } : {}) }];
    if (node.type === "hardBreak") return [{ type: "text", value: "\n" }];
    if (node.type === "inlineMath") return [{ type: "math", source: String(node.attrs?.latex ?? ""), display: false }];
    if (node.type === "image" && typeof node.attrs?.assetId === "string") return [{ type: "image", assetId: node.attrs.assetId, alt: typeof node.attrs.alt === "string" ? node.attrs.alt : "", display: false }];
    if (node.type === "bulletList" || node.type === "orderedList") return [{ type: "list", ordered: node.type === "orderedList", items: (node.content ?? []).map((item) => blocks(item.content ?? [])) }];
    if (node.type === "blockMath") return [{ type: "math", source: String(node.attrs?.latex ?? ""), display: true }];
    if (node.type === "paragraph" || node.type === "listItem") return blocks(node.content ?? []);
    return [];
  });
  const blocks = (nodes: JSONContent[]): QuestionInlineNode[] => {
    const result: QuestionInlineNode[] = [];
    nodes.forEach((node, index) => {
      if (node.type === "table") {
        result.push({ type: "table", rows: (node.content ?? []).map((row) => ({ cells: (row.content ?? []).map((cell) => ({ header: cell.type === "tableHeader", content: blocks(cell.content ?? []) })) })) });
        return;
      }
      result.push(...inline([node]));
      if (index < nodes.length - 1 && ["paragraph", "heading"].includes(node.type ?? "")) result.push({ type: "text", value: "\n" });
    });
    return result;
  };
  return { version: 1, nodes: blocks(value.content ?? []) };
}

function finalizeMathLatex(source: string) {
  const fallbacks = ["x", "y", "z", "w"];
  let index = 0;
  return source.replace(/\\placeholder(?:\[[^\]]*\])?\{([^{}]*)\}/g, (_match, hint: string) => {
    const value = hint.trim();
    return value && value !== "?" ? value : fallbacks[index++] ?? "x";
  });
}

function plainTextFromRtf(rtf: string) {
  let value = rtf.replace(/\\'([0-9a-f]{2})/gi, (_match, hex: string) => String.fromCharCode(parseInt(hex, 16)));
  value = value.replace(/\\u(-?\d+)\??/g, (_match, code: string) => String.fromCharCode((Number(code) + 65536) % 65536));
  value = value.replace(/\\(par|line|row|cell)\b ?/gi, "\n").replace(/\\tab\b ?/gi, "\t");
  // RTF uses nested groups for font/color tables and formatting. Remove control
  // words and braces while leaving their readable text and Unicode characters.
  value = value.replace(/\\[a-z]+-?\d* ?/gi, "").replace(/\\[^a-z\s]/gi, "").replace(/[{}]/g, "");
  return value.replace(/\n{3,}/g, "\n\n").trim();
}

export function TiptapQuestionTextEditor({ name, value, content, label, hint, insertEquationLabel, insertImageLabel, previewLabel, maxLength, rows, toolbarLabels }: {
  name: string; value: string; content?: unknown; label: string; hint: string; insertEquationLabel: string; insertImageLabel: string; previewLabel: string; maxLength: number; rows: number;
  toolbarLabels: { bold: string; italic: string; underline: string; undo: string; redo: string; bullets: string; numberedList: string; subscript: string; superscript: string; displayEquation: string; commonSymbols: string; chemistrySymbols: string; physicsSymbols: string; direction: string; mathTab: string; chemistryTab: string; physicsTab: string; mathUnavailable: string; textTools: string; listTools: string; insertTools: string; readyStructures: string; fraction: string; squareRoot: string; logarithm: string; matrix: string; previewSection: string; insertTable: string; addTableRow: string; addTableColumn: string; deleteTableRow: string; deleteTableColumn: string };
}) {
  const initial = useMemo(() => parseQuestionContent(content) ?? questionContentFromText(value), [content, value]);
  const [documentValue, setDocumentValue] = useState(initial);
  const [localAssets, setLocalAssets] = useState<LocalAsset[]>([]);
  const [mathOpen, setMathOpen] = useState(false);
  const [mathLatex, setMathLatex] = useState("");
  const [mathInitialValue, setMathInitialValue] = useState("");
  const [mathLoadFailed, setMathLoadFailed] = useState(false);
  const [displayEquation, setDisplayEquation] = useState(false);
  const [symbolTab, setSymbolTab] = useState<"math" | "chemistry" | "physics">("chemistry");
  const [mathNode, setMathNode] = useState<{ pos: number; display: boolean } | null>(null);
  const [direction, setDirection] = useState<"rtl" | "ltr">("rtl");
  const inputRef = useRef<HTMLInputElement>(null);
  const mathFieldHost = useRef<HTMLDivElement>(null);
  const assetRef = useRef<LocalAsset[]>([]);
  const maxHeight = Math.max(140, Math.min(520, rows * 38));

  const openMath = useCallback((latex = "", node: { pos: number; display: boolean } | null = null) => {
    setMathInitialValue(latex);
    setMathLoadFailed(false);
    setMathLatex(latex);
    setMathNode(node);
    setDisplayEquation(node?.display ?? false);
    setMathOpen(true);
  }, []);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ heading: false, blockquote: false, codeBlock: false, horizontalRule: false }),
      QuestionTable, QuestionTableRow, QuestionTableCell, QuestionTableHeader,
      TiptapSubscript,
      TiptapSuperscript,
      Mathematics.configure({
        katexOptions: { throwOnError: false },
        inlineOptions: { onClick: (node, pos) => openMath(String(node.attrs.latex ?? ""), { pos, display: false }) },
        blockOptions: { onClick: (node, pos) => openMath(String(node.attrs.latex ?? ""), { pos, display: true }) },
      }),
      QuestionImage,
      TextAlign.configure({ types: ["paragraph"], defaultAlignment: "right" }),
      Placeholder.configure({ placeholder: hint }),
    ],
    content: contentToEditor(initial),
    editorProps: { attributes: { dir: direction, class: "question-tiptap-editor w-full overflow-y-auto whitespace-pre-wrap break-words px-4 py-3 text-start text-base font-medium leading-8 outline-none" } },
    onUpdate: ({ editor: current }) => setDocumentValue(editorToContent(current.getJSON())),
  }, []);

  useEffect(() => () => assetRef.current.forEach((asset) => URL.revokeObjectURL(asset.url)), []);
  useEffect(() => {
    const onTabChange = () => { setMathOpen(false); setMathNode(null); };
    document.addEventListener("question-editor-tab-change", onTabChange);
    return () => document.removeEventListener("question-editor-tab-change", onTabChange);
  }, []);
  useEffect(() => {
    if (!editor) return;
    editor.view.dom.setAttribute("dir", direction);
  }, [direction, editor]);
  useEffect(() => {
    for (const asset of localAssets) {
      const input = document.querySelector<HTMLInputElement>(`input[data-inline-asset="${asset.id}"]`);
      if (!input) continue;
      const transfer = new DataTransfer();
      transfer.items.add(asset.file);
      input.files = transfer.files;
    }
  }, [localAssets]);
  useEffect(() => {
    if (!mathOpen || !mathFieldHost.current) return;
    let active = true;
    let field: MathFieldElement | null = null;
    void import("mathlive").then(({ MathfieldElement }) => {
      if (!active || !mathFieldHost.current) return;
      MathfieldElement.locale = "ar";
      MathfieldElement.strings = { "ar": { "tooltip.undo": "تراجع", "tooltip.redo": "إعادة", "tooltip.copy-to-clipboard": "نسخ", "tooltip.paste-from-clipboard": "لصق", "tooltip.toggle-virtual-keyboard": "إظهار لوحة المعادلات", "tooltip.toggle-keystroke-caption": "إظهار تلميحات المفاتيح", "tooltip.menu": "القائمة", "virtual-keyboard.numeric": "أرقام", "virtual-keyboard.symbols": "رموز", "virtual-keyboard.letters": "حروف", "virtual-keyboard.greek": "يونانية" } };
      const keyboardContainer = mathFieldHost.current.closest("dialog") ?? document.body;
      window.mathVirtualKeyboard.container = keyboardContainer;
      field = document.createElement("math-field") as MathFieldElement;
      field.className = "mathlive-editor-field";
      field.setAttribute("dir", "ltr");
      field.mathVirtualKeyboardPolicy = "manual";
      field.value = mathInitialValue;
      field.addEventListener("input", () => setMathLatex(field?.value ?? ""));
      mathFieldHost.current.replaceChildren(field);
      field.focus();
      window.mathVirtualKeyboard.show({ animate: true });
    }).catch(() => setMathLoadFailed(true));
    return () => {
      active = false;
      field?.remove();
      if (window.mathVirtualKeyboard) {
        window.mathVirtualKeyboard.hide({ animate: false });
        window.mathVirtualKeyboard.container = null;
      }
    };
  }, [mathOpen, mathInitialValue]);

  const insertMath = () => {
    if (!editor || !mathLatex.trim()) return;
    const finalizedLatex = finalizeMathLatex(mathLatex);
    if (mathNode) {
      if (mathNode.display) editor.commands.updateBlockMath({ latex: finalizedLatex, pos: mathNode.pos });
      else editor.commands.updateInlineMath({ latex: finalizedLatex, pos: mathNode.pos });
    } else if (displayEquation) editor.chain().focus().insertBlockMath({ latex: finalizedLatex }).run();
    else editor.chain().focus().insertInlineMath({ latex: finalizedLatex }).run();
    setMathOpen(false);
    setMathNode(null);
  };
  const toggleMark = (name: "bold" | "italic" | "underline" | "subscript" | "superscript") => {
    if (!editor) return;
    const chain = editor.chain().focus();
    if (name === "bold") chain.toggleBold().run();
    else if (name === "italic") chain.toggleItalic().run();
    else if (name === "underline") chain.toggleUnderline().run();
    else if (name === "subscript") chain.toggleSubscript().run();
    else chain.toggleSuperscript().run();
  };

  const insertTable = () => editor?.chain().focus().insertContent({ type: "table", content: Array.from({ length: 2 }, () => ({ type: "tableRow", content: Array.from({ length: 2 }, () => ({ type: "tableCell", content: [{ type: "paragraph" }] })) })) }).run();
  const editSelectedTable = (action: "row" | "column" | "delete-row" | "delete-column") => {
    if (!editor) return;
    const { $from } = editor.state.selection;
    let depth = $from.depth;
    while (depth > 0 && $from.node(depth).type.name !== "table") depth -= 1;
    if (!depth) return;
    const tableNode = $from.node(depth);
    const tablePos = $from.before(depth);
    const tableJson = tableNode.toJSON() as { type: string; content: Array<{ type: string; content: Array<{ type: string; content?: JSONContent[] }> }> };
    const rowIndex = Math.max(0, $from.index(depth));
    const cellIndex = Math.max(0, $from.index(depth + 1));
    if (action === "row") tableJson.content.splice(rowIndex + 1, 0, { type: "tableRow", content: tableJson.content[rowIndex]!.content.map(() => ({ type: "tableCell", content: [{ type: "paragraph" }] })) });
    if (action === "column") tableJson.content.forEach((row) => row.content.splice(cellIndex + 1, 0, { type: "tableCell", content: [{ type: "paragraph" }] }));
    if (action === "delete-row" && tableJson.content.length > 1) tableJson.content.splice(rowIndex, 1);
    if (action === "delete-column" && tableJson.content[0]!.content.length > 1) tableJson.content.forEach((row) => row.content.splice(cellIndex, 1));
    editor.chain().focus().insertContentAt({ from: tablePos, to: tablePos + tableNode.nodeSize }, tableJson).run();
  };

  const createLocalAsset = (file: File) => {
    const id = crypto.randomUUID();
    const url = URL.createObjectURL(file);
    const next = [...assetRef.current, { id, file, url }];
    assetRef.current = next;
    setLocalAssets(next);
    return { id, url };
  };
  const validImage = (file: File) => imageTypes.has(file.type) && file.size > 0 && file.size <= maxImageBytes;
  const addImages = (files: FileList | File[]) => {
    if (!editor) return;
    const valid = Array.from(files).filter(validImage).slice(0, Math.max(0, 30 - assetRef.current.length));
    for (const file of valid) {
      const { id, url } = createLocalAsset(file);
      editor.chain().focus().insertContent({ type: "image", attrs: { src: url, alt: file.name.slice(0, 180), assetId: id } }).run();
    }
  };
  const dataImageFile = (source: string, name: string): File | null => {
    const match = source.match(/^data:(image\/(?:jpeg|png|webp|gif));base64,([\s\S]+)$/i);
    if (!match) return null;
    try {
      const binary = atob(match[2]);
      if (binary.length > maxImageBytes) return null;
      const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
      return new File([bytes], name, { type: match[1].toLowerCase() });
    } catch { return null; }
  };
  const onPasteCapture = (event: ClipboardEvent<HTMLDivElement>) => {
    if (!editor) return;
    const html = event.clipboardData.getData("text/html");
    const plainText = event.clipboardData.getData("text/plain");
    const rtf = event.clipboardData.getData("text/rtf");
    // Some Word builds expose equations as a separate clipboard flavor instead
    // of including MathML/OMML in text/html. Read those semantic formats too,
    // so Word's fallback bitmap can be replaced with editable math.
    const clipboardTypes = Array.from(event.clipboardData.types);
    const mathFlavor = ["MathML Presentation", "MathML", "application/mathml+xml", "application/x-mathml", "text/mathml", "text/latex", "text/x-tex", "application/x-tex"]
      .map((candidate) => clipboardTypes.find((type) => type.toLowerCase() === candidate.toLowerCase()) ?? candidate)
      .find((candidate) => {
        try { return !!event.clipboardData.getData(candidate).trim(); } catch { return false; }
      });
    const mathPayload = mathFlavor ? event.clipboardData.getData(mathFlavor) : "";
    let separatelyCopiedLatex = "";
    if (mathPayload) {
      if (/mathml/i.test(mathFlavor ?? "")) {
        const xmlDocument = new DOMParser().parseFromString(mathPayload, "application/xml");
        const mathElements = Array.from(xmlDocument.getElementsByTagNameNS("*", "math"));
        if (mathElements.length) separatelyCopiedLatex = mathElements.map(mathMlToLatex).join(" ");
        else {
          const htmlDocument = new DOMParser().parseFromString(mathPayload, "text/html");
          const htmlMath = Array.from(htmlDocument.querySelectorAll("math"));
          separatelyCopiedLatex = htmlMath.length ? htmlMath.map(mathMlToLatex).join(" ") : mathMlToLatex(xmlDocument.documentElement);
        }
      } else separatelyCopiedLatex = mathPayload.replace(/^\s*(?:\\\(|\$\$?)/, "").replace(/(?:\\\)|\$\$?)\s*$/, "").trim();
    }
    const files = Array.from(event.clipboardData.items).flatMap((item) => { const file = item.kind === "file" ? item.getAsFile() : null; return file ? [file] : []; }).filter(validImage);
    if (!html.trim()) {
      const readableText = plainText.trim() || (rtf ? plainTextFromRtf(rtf) : "");
      if (readableText) {
        // Some Word/browser combinations expose a bitmap preview beside editable
        // text. Prefer the text and never paste a screenshot of the copied question.
        event.preventDefault(); event.stopPropagation();
        const paragraphs = readableText.replace(/\r\n?/g, "\n").split("\n").map((line) => ({ type: "paragraph", ...(line ? { content: [{ type: "text", text: line }] } : {}) }));
        editor.chain().focus().insertContent(paragraphs).run();
      } else if (files.length) {
        event.preventDefault(); event.stopPropagation();
        document.dispatchEvent(new CustomEvent("question-image-pasted", { detail: files[0] }));
      }
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const parsed = new DOMParser().parseFromString(html, "text/html");
    parsed.querySelectorAll("script,style,meta,link,iframe,object,embed,svg,canvas").forEach((element) => element.remove());
    parsed.querySelectorAll("p,div").forEach((block) => {
      block.innerHTML = block.innerHTML.replace(/(?:<br\s*\/?\s*>\s*){2,}/gi, "<br>");
      const hasContent = block.textContent?.replace(/[\u00a0\u200b\ufeff\s]/g, "") || block.querySelector("img,[data-type$='math']");
      if (!hasContent && !block.closest("td,th")) block.remove();
    });
    parsed.querySelectorAll("*").forEach((element) => {
      for (const attribute of Array.from(element.attributes)) {
        if (/^on/i.test(attribute.name) || ["srcset", "formaction", "action"].includes(attribute.name.toLowerCase())) element.removeAttribute(attribute.name);
      }
      // Word carries document-specific colors and font sizes in clipboard HTML.
      // Keep semantic formatting but let the app theme control readable colors and size.
      element.removeAttribute("style");
      element.removeAttribute("class");
    });
    parsed.querySelectorAll("math").forEach((element) => {
      const latex = mathMlToLatex(element);
      const display = element.getAttribute("display") === "block";
      const mathNode = parsed.createElement(display ? "div" : "span");
      mathNode.setAttribute("data-type", display ? "block-math" : "inline-math");
      mathNode.setAttribute("data-latex", latex);
      element.replaceWith(mathNode);
    });
    const officeMath = Array.from(parsed.body.querySelectorAll("*")).filter((element) => ["omath", "omathpara"].includes(element.localName.split(":").at(-1)?.toLowerCase() ?? ""));
    for (const element of officeMath) {
      if (officeMath.some((other) => other !== element && other.contains(element))) continue;
      const latex = ommlToLatex(element);
      const span = parsed.createElement("span");
      const display = element.localName.split(":").at(-1)?.toLowerCase() === "omathpara";
      span.setAttribute("data-type", display ? "block-math" : "inline-math");
      span.setAttribute("data-latex", latex);
      if (display) { const block = parsed.createElement("div"); block.setAttribute("data-type", "block-math"); block.setAttribute("data-latex", latex); element.replaceWith(block); }
      else element.replaceWith(span);
    }
    if (separatelyCopiedLatex) {
      const latex = finalizeMathLatex(separatelyCopiedLatex).slice(0, 5_000);
      const equationFallback = Array.from(parsed.querySelectorAll("img")).find((image) => {
        const width = Number(image.getAttribute("width"));
        const height = Number(image.getAttribute("height"));
        return width > 0 && width <= 320 && height > 0 && height <= 100;
      });
      if (equationFallback) {
        const equation = parsed.createElement("span");
        equation.setAttribute("data-type", "inline-math");
        equation.setAttribute("data-latex", latex);
        equationFallback.replaceWith(equation);
      }
    }
    let pastedImageCount = 0;
    let clipboardFileIndex = 0;
    const questionAttachments: File[] = [];
    parsed.querySelectorAll("img").forEach((image) => {
      if (image.hasAttribute("data-asset-id")) return;
      const source = image.getAttribute("src") ?? "";
      // Word may expose image bytes as separate clipboard items and refer to
      // them from HTML with a temporary file URL or CID.
      const file = dataImageFile(source, image.getAttribute("alt") || `pasted-image-${pastedImageCount + 1}.png`)
        ?? files[clipboardFileIndex++]
        ?? null;
      if (!file || pastedImageCount >= 30 - assetRef.current.length) { image.remove(); return; }
      const paragraph = image.closest("p,div");
      const paragraphText = paragraph?.textContent?.trim() ?? "";
      const standalone = !!paragraph && !paragraphText && Array.from(paragraph.querySelectorAll("img")).length === 1;
      if (standalone) {
        questionAttachments.push(file);
        paragraph.remove();
        pastedImageCount += 1;
        return;
      }
      const { id, url } = createLocalAsset(file);
      image.setAttribute("src", url);
      image.setAttribute("data-asset-id", id);
      image.removeAttribute("style");
      pastedImageCount += 1;
    });
    const cleanHtml = parsed.body.innerHTML;
    if (cleanHtml.trim()) editor.chain().focus().insertContent(cleanHtml).run();
    // Some Word/browser clipboard combinations provide embedded image files beside
    // HTML that contains no image references. Preserve them after the rich content.
    if (questionAttachments[0]) {
      const attachEvent = new CustomEvent("question-image-pasted", { detail: questionAttachments[0] });
      document.dispatchEvent(attachEvent);
    } else if (pastedImageCount === 0 && files.length) {
      // A bitmap with no corresponding inline HTML image is usually Word's
      // attachment preview. Keep it in the attached-image control.
      const attachEvent = new CustomEvent("question-image-pasted", { detail: files[0] });
      document.dispatchEvent(attachEvent);
    }
  };
  const onDropCapture = (event: DragEvent<HTMLDivElement>) => {
    const files = Array.from(event.dataTransfer.files);
    if (files.length) { event.preventDefault(); event.stopPropagation(); addImages(files); }
  };
  const insertText = (text: string) => editor?.chain().focus().insertContent(text).run();

  const contentJson = JSON.stringify(documentValue);
  const plainText = plainTextFromQuestionContent(documentValue).slice(0, maxLength);
  const symbolSets: Record<string, string[]> = {
    math: ["π", "α", "β", "θ", "μ", "Σ", "Δ", "√", "∞", "±", "×", "÷", "≤", "≥", "≠", "∫", "∑", "°"],
    chemistry: ["H", "C", "N", "O", "Na", "Mg", "Al", "S", "Cl", "K", "Ca", "Fe", "Cu", "Zn", "Br", "Ag", "H₂O", "CO₂", "NH₃", "CH₄", "NaCl", "H₂SO₄", "HNO₃", "HCl", "NaOH", "CaCO₃", "H⁺", "OH⁻", "NH₄⁺", "SO₄²⁻", "NO₃⁻", "CO₃²⁻", "PO₄³⁻", "→", "⇌", "↑", "↓", "(s)", "(l)", "(g)", "(aq)"],
    physics: ["F = ma", "v = u + at", "s = ut + ½at²", "E = mc²", "V = IR", "P = VI", "p = mv", "W = Fd", "g ≈ 9.8 m/s²", "ρ = m/V", "λ = v/f", "Ω", "J", "Pa", "m/s", "m/s²"],
  };
  const activeSymbols = symbolSets[symbolTab];
  const insertMathTemplate = (template: string) => {
    const field = mathFieldHost.current?.querySelector("math-field") as MathFieldElement | null;
    field?.insert(template, { focus: true, selectionMode: "placeholder" });
    setMathLatex(field?.value ?? mathLatex);
  };
  const previewNode: ReactNode = documentValue.nodes.length ? <QuestionContent content={documentValue} fallbackText={plainText} /> : null;

  return <div className="grid gap-0" dir="rtl">
    <label className="mb-2 text-sm font-bold">{label}</label>
    <input type="hidden" name={name} value={plainText} />
    <input type="hidden" name={`${name}Content`} value={contentJson} />
    <input type="hidden" name={`${name}InlineAssetIds`} value={JSON.stringify(localAssets.map((asset) => asset.id))} />
    <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple className="hidden" onChange={(event) => { if (event.currentTarget.files) addImages(event.currentTarget.files); event.currentTarget.value = ""; }} />
    {localAssets.map((asset) => <input key={asset.id} data-inline-asset={asset.id} name={`inlineAsset_${asset.id}`} type="file" className="hidden" />)}
    <div className="question-editor-toolbar rounded-t-xl border border-border bg-muted/40 p-2" role="toolbar" aria-label={label}>
      <span className="sr-only">{toolbarLabels.textTools}</span>
      <div className="question-editor-tool-group" aria-label={toolbarLabels.textTools}>{[{ name: "bold" as const, title: toolbarLabels.bold, icon: <Bold className="size-4" /> }, { name: "italic" as const, title: toolbarLabels.italic, icon: <Italic className="size-4" /> }, { name: "underline" as const, title: toolbarLabels.underline, icon: <Underline className="size-4" /> }, { name: "subscript" as const, title: toolbarLabels.subscript, icon: <Subscript className="size-4" /> }, { name: "superscript" as const, title: toolbarLabels.superscript, icon: <Superscript className="size-4" /> }].map((item) => <Button key={item.name} type="button" size="icon-sm" variant="ghost" title={item.title} aria-label={item.title} onMouseDown={(event) => event.preventDefault()} onClick={() => toggleMark(item.name)}>{item.icon}</Button>)}</div>
      <div className="question-editor-tool-group" aria-label={toolbarLabels.listTools}><Button type="button" size="icon-sm" variant="ghost" title={toolbarLabels.bullets} aria-label={toolbarLabels.bullets} onMouseDown={(event) => event.preventDefault()} onClick={() => editor?.chain().focus().toggleBulletList().run()}><List className="size-4" /></Button><Button type="button" size="icon-sm" variant="ghost" title={toolbarLabels.numberedList} aria-label={toolbarLabels.numberedList} onMouseDown={(event) => event.preventDefault()} onClick={() => editor?.chain().focus().toggleOrderedList().run()}><ListOrdered className="size-4" /></Button></div>
      <div className="question-editor-tool-group" aria-label={toolbarLabels.insertTools}><Button type="button" variant="ghost" size="sm" onMouseDown={(event) => event.preventDefault()} onClick={() => openMath()}><Sigma className="size-4" />{insertEquationLabel}</Button><Button type="button" variant="ghost" size="sm" onMouseDown={(event) => event.preventDefault()} onClick={() => inputRef.current?.click()}><ImagePlus className="size-4" />{insertImageLabel}</Button><Button type="button" variant="ghost" size="sm" title={toolbarLabels.insertTable} onMouseDown={(event) => event.preventDefault()} onClick={insertTable}><TableIcon className="size-4" />{toolbarLabels.insertTable}</Button>{["row", "column", "delete-row", "delete-column"].map((action) => { const key = ({ row: "addTableRow", column: "addTableColumn", "delete-row": "deleteTableRow", "delete-column": "deleteTableColumn" } as const)[action as "row" | "column" | "delete-row" | "delete-column"]; return <Button key={action} type="button" variant="ghost" size="sm" title={toolbarLabels[key]} onMouseDown={(event) => event.preventDefault()} onClick={() => editSelectedTable(action as "row" | "column" | "delete-row" | "delete-column")}>{toolbarLabels[key]}</Button>; })}</div>
      <div className="question-editor-tool-group question-editor-history" aria-label={toolbarLabels.textTools}><Button type="button" size="icon-sm" variant="ghost" title={toolbarLabels.undo} aria-label={toolbarLabels.undo} onMouseDown={(event) => event.preventDefault()} onClick={() => editor?.chain().focus().undo().run()}><Undo2 className="size-4" /></Button><Button type="button" size="icon-sm" variant="ghost" title={toolbarLabels.redo} aria-label={toolbarLabels.redo} onMouseDown={(event) => event.preventDefault()} onClick={() => editor?.chain().focus().redo().run()}><Redo2 className="size-4" /></Button><Button type="button" size="icon-sm" variant="ghost" title={toolbarLabels.direction} aria-label={toolbarLabels.direction} onMouseDown={(event) => event.preventDefault()} onClick={() => { const next = direction === "rtl" ? "ltr" : "rtl"; setDirection(next); editor?.chain().focus().setTextAlign(next === "rtl" ? "right" : "left").run(); }}>{direction === "rtl" ? <AlignRight className="size-4" /> : <AlignLeft className="size-4" />}</Button></div>
    </div>
    {mathOpen && <Card className="grid gap-3 rounded-t-none border-t-0 p-3 sm:p-4">
      {mathLoadFailed ? <p role="alert" className="rounded-lg bg-destructive/5 p-3 text-sm font-semibold text-destructive">{toolbarLabels.mathUnavailable}</p> : <div ref={mathFieldHost} className="min-h-16 rounded-xl border border-border bg-background p-3" dir="ltr" aria-label={insertEquationLabel} />}
      <div className="grid gap-2"><p className="text-xs font-bold text-muted-foreground">{toolbarLabels.readyStructures}</p><div className="flex flex-wrap gap-2">{[{ label: toolbarLabels.fraction, tex: "\\frac{#?}{#?}" }, { label: toolbarLabels.squareRoot, tex: "\\sqrt{#?}" }, { label: toolbarLabels.logarithm, tex: "\\log_{#?}(#?)" }, { label: toolbarLabels.matrix, tex: "\\begin{bmatrix}#?&#?\\\\#?&#?\\end{bmatrix}" }].map((item) => <Button key={item.label} type="button" size="sm" variant="outline" onClick={() => insertMathTemplate(item.tex)}>{item.label}</Button>)}</div></div>
      <div className="flex flex-wrap gap-2" aria-label={toolbarLabels.commonSymbols}>{symbolSets.math.map((symbol, index) => <Button key={`${symbol}-${index}`} type="button" size="sm" variant="outline" dir="ltr" onMouseDown={(event) => event.preventDefault()} onClick={() => { const field = mathFieldHost.current?.querySelector("math-field") as MathFieldElement | null; field?.insert(symbol, { focus: true }); setMathLatex(field?.value ?? mathLatex); }}>{symbol}</Button>)}</div>
      <label className="flex items-center gap-2 text-xs font-semibold"><input type="checkbox" checked={displayEquation} onChange={(event) => setDisplayEquation(event.target.checked)} className="accent-brand" />{toolbarLabels.displayEquation}</label>
      <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => { setMathOpen(false); setMathNode(null); }}>{toolbarLabels.undo}</Button><Button type="button" color="brand" onClick={insertMath}>{insertEquationLabel}</Button></div>
    </Card>}
    <div onPasteCapture={onPasteCapture} onDropCapture={onDropCapture} onDragOver={(event) => { if (Array.from(event.dataTransfer.types).includes("Files")) event.preventDefault(); }} className="question-editor-scroll rounded-b-xl border border-t-0 border-border bg-background focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/10" style={{ height: maxHeight, minHeight: Math.max(100, rows * 24), maxHeight }}>
      {editor ? <EditorContent editor={editor} /> : <div className="px-4 py-3 text-sm text-muted-foreground">{hint}</div>}
    </div>
    <p className="mt-2 text-xs font-medium text-muted-foreground">{hint}</p>
    <details className="mt-2 rounded-xl border border-border bg-card p-3"><summary className="cursor-pointer text-sm font-bold">{toolbarLabels.readyStructures}</summary><div className="mt-3 grid gap-3">
      <div role="tablist" className="flex gap-1 rounded-lg bg-muted/50 p-1">{([{ id: "math", label: toolbarLabels.commonSymbols }, { id: "chemistry", label: toolbarLabels.chemistrySymbols }, { id: "physics", label: toolbarLabels.physicsSymbols }] as const).map((tab) => <button key={tab.id} type="button" role="tab" aria-selected={symbolTab === tab.id} onMouseDown={(event) => event.preventDefault()} onClick={() => setSymbolTab(tab.id)} className={`min-h-9 rounded-md px-3 text-xs font-bold ${symbolTab === tab.id ? "bg-card text-brand shadow-sm" : "text-muted-foreground"}`}>{tab.label}</button>)}</div>
      <div className="flex flex-wrap gap-2">{activeSymbols.map((symbol, index) => <button key={`${symbol}-${index}`} type="button" dir="ltr" onMouseDown={(event) => event.preventDefault()} onClick={() => insertText(symbol)} className="min-h-9 rounded-lg border border-border bg-background px-2.5 text-xs font-semibold hover:border-brand hover:text-brand">{symbol}</button>)}</div>
    </div></details>
    {documentValue.nodes.length > 0 && <details className="mt-2 rounded-xl border border-border bg-card p-3"><summary className="cursor-pointer text-sm font-bold">{previewLabel}</summary><div className="mt-2 max-h-60 overflow-auto text-start text-sm font-semibold leading-7" dir={direction}>{previewNode}</div></details>}
  </div>;
}
