"use client";

import { useState, type ComponentProps } from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { IconButton } from "./icon-button";
import { Input } from "./input";

type PasswordInputProps = Omit<ComponentProps<typeof Input>, "type" | "value" | "defaultValue"> & {
  value?: string;
  defaultValue?: string;
  showStrength?: boolean;
};

const strengthLabels = ["Weak", "Fair", "Good", "Strong"];

export function PasswordInput({ showStrength, className, value, defaultValue = "", onChange, disabled, ...props }: PasswordInputProps) {
  const [revealed, setRevealed] = useState(false);
  const [uncontrolled, setUncontrolled] = useState(defaultValue);
  const password = value ?? uncontrolled;
  const variety = [/[a-z]/, /[A-Z]/, /\d/, /[^\p{L}\p{N}\s]/u].filter((pattern) => pattern.test(password)).length;
  const strength = password.length >= 16 ? 4 : password.length >= 12 ? Math.min(4, variety + 1) : password.length >= 8 ? 2 : 1;

  return (
    <div className="space-y-2">
      <div className="relative">
        <Input
          {...props}
          type={revealed ? "text" : "password"}
          value={password}
          disabled={disabled}
          onChange={(event) => {
            if (value === undefined) setUncontrolled(event.currentTarget.value);
            onChange?.(event);
          }}
          className={cn("min-h-11 pr-12 [&::-ms-reveal]:hidden", className)}
        />
        <IconButton
          type="button"
          aria-label={revealed ? "Hide password" : "Show password"}
          className="absolute right-0 top-0"
          disabled={disabled}
          onClick={() => setRevealed((current) => !current)}
        >
          {revealed ? <EyeOff aria-hidden className="size-4" /> : <Eye aria-hidden className="size-4" />}
        </IconButton>
      </div>
      {showStrength && !!password && (
        <div className="flex items-center gap-2 text-xs text-ink-muted">
          <meter min={0} max={4} value={strength} aria-label="Estimated password strength" className="min-w-12 flex-1 accent-accent" />
          <span>{strengthLabels[strength - 1]}</span>
        </div>
      )}
    </div>
  );
}
