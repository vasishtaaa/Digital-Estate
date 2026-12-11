import { useId, type ComponentPropsWithRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { FieldLabel } from "./field-label";

interface ControlAttributes {
  id: string;
  required?: boolean;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
}

type FormFieldProps = Omit<ComponentPropsWithRef<"div">, "children"> & {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  controlId?: string;
  children: (attributes: ControlAttributes) => ReactNode;
};

export function FormField({ controlId, label, hint, error, required, children, className, ...props }: FormFieldProps) {
  const generatedId = useId();
  const id = controlId ?? generatedId;
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ");

  return (
    <div className={cn("space-y-1", className)} {...props}>
      <FieldLabel htmlFor={id}>{label}{required && <span aria-hidden className="ml-1 text-danger">*</span>}</FieldLabel>
      {hint && <p id={`${id}-hint`} className="text-sm text-ink-muted">{hint}</p>}
      {children({ id, required, "aria-describedby": describedBy || undefined, "aria-invalid": error ? true : undefined })}
      {error && <p id={`${id}-error`} className="text-sm font-medium text-danger">{error}</p>}
    </div>
  );
}
