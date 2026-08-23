"use client";

import { useState, type ReactNode } from "react";

export function AdminAccessEditor({
  title,
  fullLabel,
  limitedLabel,
  fullHelp,
  limitedHelp,
  defaultMode = "limited",
  allowFull = false,
  children,
}: {
  title?: string;
  fullLabel: string;
  limitedLabel: string;
  fullHelp?: string;
  limitedHelp?: string;
  defaultMode?: "full" | "limited";
  allowFull?: boolean;
  children: ReactNode;
}) {
  const [mode, setMode] = useState<"full" | "limited">(allowFull ? defaultMode : "limited");

  return (
    <div className="grid gap-4">
      <fieldset>
        <legend className="mb-2 text-sm font-bold">{title ?? `${fullLabel} / ${limitedLabel}`}</legend>
        <div className={`grid gap-3 ${allowFull ? "sm:grid-cols-2" : "grid-cols-1"}`}>
          {allowFull && (
            <label className={`admin-choice-card ${mode === "full" ? "is-selected" : ""}`}>
              <input type="radio" name="accessMode" value="full" checked={mode === "full"} onChange={() => setMode("full")} />
              <span className="grid gap-0.5">
                <strong>{fullLabel}</strong>
                {fullHelp && <small className="font-medium text-muted-foreground">{fullHelp}</small>}
              </span>
            </label>
          )}
          <label className={`admin-choice-card ${mode === "limited" ? "is-selected" : ""}`}>
            <input type="radio" name="accessMode" value="limited" checked={mode === "limited"} onChange={() => setMode("limited")} />
            <span className="grid gap-0.5">
              <strong>{limitedLabel}</strong>
              {limitedHelp && <small className="font-medium text-muted-foreground">{limitedHelp}</small>}
            </span>
          </label>
        </div>
      </fieldset>

      {mode === "limited" && children}
    </div>
  );
}
