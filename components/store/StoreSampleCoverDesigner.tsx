"use client";

import Image from "next/image";
import { useState } from "react";
import { useTranslations } from "next-intl";

const palettes = [
  { name: "blue", from: "#082f6b", to: "#3589e8", accent: "#dbeafe" },
  { name: "purple", from: "#312e81", to: "#8b5cf6", accent: "#ede9fe" },
  { name: "green", from: "#064e3b", to: "#10b981", accent: "#d1fae5" },
];

export function StoreSampleCoverDesigner({ bookId, title, coverBrand, coverCaption, coverDirection }: { bookId: string; title: string; coverBrand: string; coverCaption: string; coverDirection: "rtl" | "ltr" }) {
  const t = useTranslations("AdminStoreProductEditor");
  const [preview, setPreview] = useState<string | null>(null);
  const [chosen, setChosen] = useState(0);

  const generate = async (index: number) => {
    setChosen(index);
    await document.fonts?.ready;
    const canvas = document.createElement("canvas");
    canvas.width = 1000;
    canvas.height = 1000;
    const context = canvas.getContext("2d");
    const fileInput = document.querySelector<HTMLInputElement>(`input[name="sampleCover-${CSS.escape(bookId)}"]`);
    if (!context || !fileInput) return;
    const palette = palettes[index];
    const gradient = context.createLinearGradient(0, 0, 1000, 1000);
    gradient.addColorStop(0, palette.from);
    gradient.addColorStop(1, palette.to);
    context.fillStyle = gradient;
    context.fillRect(0, 0, 1000, 1000);
    context.fillStyle = "rgba(255,255,255,.07)";
    context.beginPath(); context.arc(880, 110, 320, 0, Math.PI * 2); context.fill();
    context.beginPath(); context.arc(60, 990, 390, 0, Math.PI * 2); context.fill();
    context.strokeStyle = "rgba(255,255,255,.24)"; context.lineWidth = 2;
    context.beginPath(); context.arc(880, 110, 245, 0, Math.PI * 2); context.stroke();
    context.direction = coverDirection;
    context.textAlign = "center";
    context.fillStyle = palette.accent;
    context.font = "bold 38px Tajawal, sans-serif";
    context.fillText(coverBrand, 500, 275, 800);
    context.fillStyle = "#ffffff";
    context.font = "bold 76px Tajawal, sans-serif";
    const words = title.split(/\s+/);
    const lines: string[] = [];
    let line = "";
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (context.measureText(next).width > 760 && line) { lines.push(line); line = word; }
      else line = next;
    }
    if (line) lines.push(line);
    lines.slice(0, 4).forEach((text, lineIndex) => context.fillText(text, 500, 470 + lineIndex * 100, 800));
    context.fillStyle = "rgba(255,255,255,.82)";
    context.font = "bold 30px Tajawal, sans-serif";
    context.fillText(coverCaption, 500, 880, 800);
    canvas.toBlob((blob) => {
      if (!blob) return;
      const file = new File([blob], `ghasham-${bookId}-cover.png`, { type: "image/png" });
      const transfer = new DataTransfer();
      transfer.items.add(file);
      fileInput.files = transfer.files;
      setPreview(URL.createObjectURL(blob));
    }, "image/png");
  };

  return <div className="grid gap-2">
    <div className="flex flex-wrap items-center gap-2">{palettes.map((palette, index) => <button key={palette.name} type="button" onClick={() => void generate(index)} aria-pressed={chosen === index} className={`size-8 rounded-full border-2 transition ${chosen === index ? "border-foreground ring-2 ring-brand/30" : "border-border"}`} style={{ background: `linear-gradient(135deg,${palette.from},${palette.to})` }} title={t("generateCover", {color:t(palette.name)})} aria-label={t("generateCover", {color:t(palette.name)})} />)}<span className="text-[11px] text-muted-foreground">{t("coverHint")}</span></div>
    {preview && <Image src={preview} alt={t("coverPreview", {title})} width={90} height={90} unoptimized className="size-[72px] rounded-lg border border-border object-cover" />}
    <input name={`sampleCover-${bookId}`} type="file" accept="image/png,image/jpeg,image/webp" className="text-xs file:me-3 file:rounded-lg file:border-0 file:bg-brand/10 file:px-3 file:py-2 file:font-bold file:text-brand" />
  </div>;
}
