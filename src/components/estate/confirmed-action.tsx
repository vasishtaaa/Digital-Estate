"use client";

import { useId, useState, type ReactNode } from "react";
import { AlertDialog } from "@/components/ui/alert-dialog";
import { FieldLabel } from "@/components/ui/field-label";
import { Input } from "@/components/ui/input";

export function ConfirmedAction({ trigger, heading, consequence, confirmLabel, onConfirm, typedValue }: {
  trigger: ReactNode; heading: string; consequence: string; confirmLabel: string;
  onConfirm: () => void | Promise<void>; typedValue?: string;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [value, setValue] = useState("");
  const [failed, setFailed] = useState(false);
  const id = useId();

  async function confirm() {
    setBusy(true);
    setFailed(false);
    try {
      await onConfirm();
      setOpen(false);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AlertDialog trigger={trigger} open={open} onOpenChange={(next) => { setOpen(next); setValue(""); setFailed(false); }}
      heading={heading} description={consequence} confirmLabel={confirmLabel} onConfirm={() => { void confirm(); }}
      busy={busy} confirmDisabled={typedValue != null && value !== typedValue}>
      {typedValue != null && <div><FieldLabel htmlFor={id}>Type {typedValue} to continue</FieldLabel><Input id={id} value={value} disabled={busy} onChange={(event) => setValue(event.target.value)} /></div>}
      {failed && <p className="text-sm text-danger" role="alert">This action couldn’t finish. Try again.</p>}
    </AlertDialog>
  );
}
