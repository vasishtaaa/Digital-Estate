"use client";

import { useState, type ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils";

type OtpInputProps = Omit<ComponentPropsWithRef<"input">, "type" | "value" | "defaultValue" | "maxLength"> & {
  value?: string;
  defaultValue?: string;
  onValueChange?: (code: string) => void;
};

const CODE_LENGTH = 6;
const normalize = (value: string) => value.replace(/\D/g, "").slice(0, CODE_LENGTH);

export function OtpInput({ value, defaultValue = "", onValueChange, onChange, onPaste, className, ...props }: OtpInputProps) {
  const [uncontrolled, setUncontrolled] = useState(() => normalize(defaultValue));
  const code = value === undefined ? uncontrolled : normalize(value);

  function update(next: string) {
    const normalized = normalize(next);
    if (value === undefined) setUncontrolled(normalized);
    onValueChange?.(normalized);
  }

  return (
    <div className={cn("group relative grid w-full max-w-[18.5rem] grid-cols-6 gap-1.5 rounded-lg focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus", className)}>
      <input
        {...props}
        type="text"
        autoComplete="one-time-code"
        inputMode="numeric"
        pattern="[0-9]{6}"
        maxLength={CODE_LENGTH}
        className="absolute inset-0 z-10 size-full cursor-text opacity-0 disabled:cursor-not-allowed"
        value={code}
        onChange={(event) => {
          onChange?.(event);
          update(event.currentTarget.value);
        }}
        onPaste={(event) => {
          onPaste?.(event);
          if (event.defaultPrevented) return;
          const pasted = event.clipboardData.getData("text");
          const start = event.currentTarget.selectionStart ?? code.length;
          const end = event.currentTarget.selectionEnd ?? code.length;
          if (!/\d/.test(pasted)) return;
          event.preventDefault();
          update(normalize(pasted).length === CODE_LENGTH ? pasted : code.slice(0, start) + pasted + code.slice(end));
        }}
      />
      {Array.from({ length: CODE_LENGTH }, (_, index) => (
        <span
          aria-hidden
          className={cn(
            "grid h-11 w-full max-w-9 place-items-center rounded-md border border-line-strong bg-surface-muted font-mono text-lg tabular-nums text-ink sm:max-w-11",
            index === code.length && "group-focus-within:border-focus"
          )}
          key={index}
        >
          {code[index] || "·"}
        </span>
      ))}
    </div>
  );
}
