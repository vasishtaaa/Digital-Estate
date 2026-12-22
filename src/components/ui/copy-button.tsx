"use client";

import { Copy } from "lucide-react";
import type { ComponentProps } from "react";
import ParticleButton from "@/components/kokonutui/particle-button";

type CopyButtonProps = Pick<ComponentProps<typeof ParticleButton>,
  "variant" | "className" | "disabled" | "aria-label" | "title"
> & { text: string; label?: string };

export function CopyButton({ text, label = "Copy", variant = "secondary", ...props }: CopyButtonProps) {
  return (
    <ParticleButton
      aria-label={label}
      {...props}
      variant={variant}
      size="sm"
      pendingLabel="Copying"
      successLabel="Copied"
      errorLabel="Could not copy"
      onClick={async () => navigator.clipboard.writeText(text)}
    >
      <Copy aria-hidden className="size-4" />{label}
    </ParticleButton>
  );
}
