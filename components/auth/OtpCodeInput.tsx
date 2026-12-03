"use client";

import { useEffect, useRef } from "react";

const OTP_LENGTH = 6;

function normalizeDigits(value: string) {
  return value
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
    .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)));
}

function extractOtp(value: string) {
  const normalized = normalizeDigits(value);
  const exact = normalized.match(/(?:^|\D)(\d{6})(?:\D|$)/)?.[1];
  if (exact) return exact;
  return normalized.replace(/\D/g, "").slice(0, OTP_LENGTH);
}

export default function OtpCodeInput({
  value,
  onChange,
  disabled,
  label,
  onComplete,
}: {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  label: string;
  onComplete?: (code: string) => void;
}) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const completedCode = useRef("");
  const digits = Array.from({ length: OTP_LENGTH }, (_, index) => value[index] || "");

  useEffect(() => {
    if (value.length !== OTP_LENGTH) {
      completedCode.current = "";
      return;
    }
    if (completedCode.current === value) return;
    completedCode.current = value;
    onComplete?.(value);
  }, [onComplete, value]);

  const setFullCode = (raw: string) => {
    const code = extractOtp(raw);
    if (!code) return false;
    onChange(code);
    const focusIndex = Math.min(code.length, OTP_LENGTH) - 1;
    window.requestAnimationFrame(() => refs.current[Math.max(0, focusIndex)]?.focus());
    return true;
  };

  return (
    <fieldset className="grid gap-2" disabled={disabled}>
      <legend className="text-sm font-bold text-foreground">{label}</legend>
      <div dir="ltr" className="grid grid-cols-6 gap-2 sm:gap-3">
        {digits.map((digit, index) => (
          <input
            key={index}
            ref={(node) => { refs.current[index] = node; }}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete={index === 0 ? "one-time-code" : "off"}
            maxLength={index === 0 ? OTP_LENGTH : 1}
            value={digit}
            aria-label={`${label} ${index + 1}`}
            onFocus={(event) => event.currentTarget.select()}
            onPaste={(event) => {
              event.preventDefault();
              setFullCode(event.clipboardData.getData("text"));
            }}
            onChange={(event) => {
              const raw = event.target.value;
              if (raw.length > 1 && setFullCode(raw)) return;

              const nextDigit = extractOtp(raw).slice(-1);
              const next = digits.slice();
              next[index] = nextDigit;
              onChange(next.join("").slice(0, OTP_LENGTH));

              if (nextDigit && index < OTP_LENGTH - 1) {
                window.requestAnimationFrame(() => refs.current[index + 1]?.focus());
              }
            }}
            onKeyDown={(event) => {
              if (event.key === "Backspace") {
                if (digit) {
                  const next = digits.slice();
                  next[index] = "";
                  onChange(next.join(""));
                  event.preventDefault();
                  return;
                }
                if (index > 0) {
                  const next = digits.slice();
                  next[index - 1] = "";
                  onChange(next.join(""));
                  refs.current[index - 1]?.focus();
                  event.preventDefault();
                }
              }

              if (event.key === "ArrowLeft" && index > 0) refs.current[index - 1]?.focus();
              if (event.key === "ArrowRight" && index < OTP_LENGTH - 1) refs.current[index + 1]?.focus();
            }}
            className="h-14 min-w-0 rounded-2xl border border-border bg-background text-center text-xl font-black tabular-nums outline-none transition focus:border-brand focus:ring-3 focus:ring-brand/15 disabled:opacity-60 sm:h-16"
          />
        ))}
      </div>
    </fieldset>
  );
}
