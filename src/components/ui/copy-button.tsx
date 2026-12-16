"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button, type ButtonProps } from "./button";

type CopyButtonProps = Omit<ButtonProps, "size" | "children" | "onClick"> & { text: string; label?: string };

export function CopyButton({ text, label = "Copy", variant = "secondary", ...props }: CopyButtonProps) {
  const [result, setResult] = useState<"copied" | "failed" | null>(null);
  const Icon = result === "copied" ? Check : Copy;

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button {...props} type="button" size="sm" variant={variant} onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setResult("copied");
        } catch {
          setResult("failed");
        }
      }}>
        <Icon aria-hidden className="size-4" />{label}
      </Button>
      <span role="status" className="text-xs text-ink-muted">
        {result === "copied" && "Copied"}
        {result === "failed" && "Could not copy"}
      </span>
    </span>
  );
}
