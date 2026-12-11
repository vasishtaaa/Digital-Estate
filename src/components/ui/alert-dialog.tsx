"use client";

import { useRef, type ComponentProps, type ReactNode } from "react";
import { Button } from "./button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "./dialog";

type AlertDialogProps = ComponentProps<typeof DialogContent> & {
  trigger?: ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  confirmLabel: string;
  onConfirm: () => void;
  busy?: boolean;
  confirmDisabled?: boolean;
};

export function AlertDialog({
  trigger, open, onOpenChange, confirmLabel, onConfirm, busy, confirmDisabled, children, ...content
}: AlertDialogProps) {
  const cancel = useRef<HTMLButtonElement>(null);

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!busy) onOpenChange(next); }}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent
        {...content}
        role="alertdialog"
        showClose={false}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          cancel.current?.focus();
        }}
        onEscapeKeyDown={(event) => { if (busy) event.preventDefault(); }}
        onPointerDownOutside={(event) => event.preventDefault()}
      >
        {children}
        <div className="flex flex-wrap justify-end gap-2">
          <DialogClose asChild><Button ref={cancel} type="button" variant="secondary" disabled={busy}>Cancel</Button></DialogClose>
          <Button type="button" variant="danger" loading={busy} disabled={confirmDisabled} onClick={onConfirm}>{confirmLabel}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
