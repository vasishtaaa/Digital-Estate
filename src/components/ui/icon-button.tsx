import type { ComponentPropsWithRef } from "react";
import { Button } from "./button";

type IconButtonProps = ComponentPropsWithRef<"button"> & {
  "aria-label": string;
  loading?: boolean;
  variant?: "ghost" | "secondary" | "danger";
};

export function IconButton({ variant = "ghost", ...props }: IconButtonProps) {
  return <Button variant={variant} size="icon" {...props} />;
}
