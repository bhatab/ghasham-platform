"use client";

import { useRef, useState, type ChangeEvent } from "react";

function findDominantColor(data: Uint8ClampedArray) {
  const counts = new Map<number, number>();
  for (let i = 0; i < data.length; i += 16) {
    if (data[i + 3] < 200) continue;
    const r = data[i] >> 4;
    const g = data[i + 1] >> 4;
    const b = data[i + 2] >> 4;
    const key = (r << 8) | (g << 4) | b;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  let winner = 0;
  let maxCount = -1;
  for (const [key, count] of counts) if (count > maxCount) { winner = key; maxCount = count; }
  if (maxCount < 0) return "#ffffff";
  const channel = (n: number) => Math.min(255, (n * 16) + 8).toString(16).padStart(2, "0");
  return `#${channel((winner >> 8) & 15)}${channel((winner >> 4) & 15)}${channel(winner & 15)}`;
}

export function SquareImageUpload({ name, required = false, className }: { name: string; required?: boolean; className?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const normalize = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setWorking(true);
    setError("");
    try {
      const bitmap = await createImageBitmap(file);
      const sample = document.createElement("canvas");
      sample.width = 32;
      sample.height = 32;
      const sampleContext = sample.getContext("2d", { willReadFrequently: true });
      if (!sampleContext) throw new Error("Canvas is unavailable");
      sampleContext.drawImage(bitmap, 0, 0, 32, 32);
      const background = findDominantColor(sampleContext.getImageData(0, 0, 32, 32).data);
      const side = 1200;
      const canvas = document.createElement("canvas");
      canvas.width = side;
      canvas.height = side;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Canvas is unavailable");
      context.fillStyle = background;
      context.fillRect(0, 0, side, side);
      const scale = Math.min(side / bitmap.width, side / bitmap.height);
      const width = bitmap.width * scale;
      const height = bitmap.height * scale;
      context.drawImage(bitmap, (side - width) / 2, (side - height) / 2, width, height);
      bitmap.close();
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((result) => result ? resolve(result) : reject(new Error("Image conversion failed")), "image/webp", 0.9));
      const normalized = new File([blob], `${file.name.replace(/\.[^.]+$/, "")}-square.webp`, { type: "image/webp", lastModified: Date.now() });
      const transfer = new DataTransfer();
      transfer.items.add(normalized);
      if (input.current) input.current.files = transfer.files;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "تعذر تجهيز الصورة.");
      event.target.value = "";
    } finally { setWorking(false); }
  };
  return <span className="grid gap-1.5"><input ref={input} name={name} type="file" accept="image/png,image/jpeg,image/webp" required={required} disabled={working} onChange={(event) => void normalize(event)} className={className}/>{working && <span className="text-xs text-muted-foreground">يتم تجهيز الصورة المربعة…</span>}{error && <span role="alert" className="text-xs text-destructive">{error}</span>}</span>;
}
