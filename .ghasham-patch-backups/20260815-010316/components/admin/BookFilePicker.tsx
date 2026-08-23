"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";

const MAX_MB = 10;
const ALLOWED = ["pdf", "doc", "docx", "txt", "ppt", "pptx"];

export function BookFilePicker({ required, label }: { required: boolean; label: string }) {
  const t = useTranslations("Admin");
  const [info, setInfo] = useState("");
  const [error, setError] = useState("");

  return (
    <label className="grid gap-2 text-sm font-bold sm:col-span-2">
      <span>{label}</span>
      <input
        name="file"
        type="file"
        required={required}
        accept=".pdf,.doc,.docx,.txt,.ppt,.pptx"
        className="rounded-xl border border-dashed border-border bg-muted/30 p-3 text-sm file:me-3 file:rounded-lg file:border-0 file:bg-brand file:px-3 file:py-2 file:font-bold file:text-white"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          setError("");
          if (!file) return setInfo("");

          const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
          const sizeMb = file.size / 1024 / 1024;
          setInfo(`${file.name} — ${sizeMb.toFixed(2)} MB — ${file.type || extension.toUpperCase()}`);

          if (!ALLOWED.includes(extension)) setError(t("unsupportedFileType"));
          else if (sizeMb > MAX_MB) setError(t("fileTooLarge", { max: MAX_MB }));
        }}
      />
      {info && <span className="rounded-lg bg-muted px-3 py-2 text-xs font-medium text-muted-foreground">{info}</span>}
      {error && <span className="text-xs font-bold text-destructive">{error}</span>}
    </label>
  );
}
