import { useId, type ComponentPropsWithRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";

type RadioGroupProps = Omit<ComponentPropsWithRef<"fieldset">, "onChange"> & {
  legend: ReactNode;
  name?: string;
  value: string;
  onValueChange: (value: string) => void;
  options: ReadonlyArray<{ value: string; label: ReactNode; disabled?: boolean }>;
  required?: boolean;
};

export function RadioGroup({ legend, name, value, onValueChange, required, options, className, ...props }: RadioGroupProps) {
  const generatedName = useId();
  return (
    <fieldset className={cn("space-y-1", className)} {...props}>
      <legend className="mb-2 text-sm font-medium text-ink">{legend}</legend>
      {options.map((option) => (
        <label key={option.value} className="flex min-h-11 items-center gap-2.5 text-sm text-ink">
          <input
            type="radio"
            className="size-6 shrink-0 accent-accent disabled:opacity-55"
            name={name ?? generatedName}
            checked={value === option.value}
            onChange={() => onValueChange(option.value)}
            value={option.value}
            disabled={option.disabled}
            required={required}
          />
          {option.label}
        </label>
      ))}
    </fieldset>
  );
}
