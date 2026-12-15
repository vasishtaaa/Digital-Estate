"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, HandHeart, Trash2 } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  FieldLabel,
  Input,
  Select,
  Skeleton,
  Textarea,
} from "@/components/ui/primitives";
import { useToast } from "@/components/providers/toast-provider";

interface DelegateRecord {
  id: string;
  record_key: string;
  isActive: boolean;
  payload: {
    delegateName: string;
    delegateEmail: string;
    taskCategories: string[];
    taskInstructions: string;
    expiresAt: string;
    status: string;
  };
}

const TASK_OPTIONS = [
  { value: "bill_payments", label: "Bill payments" },
  { value: "hospital_payments", label: "Hospital payments" },
  { value: "care_coordination", label: "Care coordination" },
];

export default function IncapacityDelegatesPage() {
  const { toast } = useToast();
  const [records, setRecords] = useState<DelegateRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [categories, setCategories] = useState<string[]>(["bill_payments"]);
  const [instructions, setInstructions] = useState("");
  const [durationDays, setDurationDays] = useState("7");
  const [error, setError] = useState<string | null>(null);

  const fetchRecords = useCallback(async () => {
    const response = await fetch("/api/estate-features?recordType=delegation");
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? "Could not load delegates.");
    return data.records as DelegateRecord[];
  }, []);

  const load = useCallback(async () => {
    try {
      setRecords(await fetchRecords());
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load delegates.");
    } finally {
      setLoading(false);
    }
  }, [fetchRecords]);

  useEffect(() => {
    let cancelled = false;
    fetchRecords()
      .then((data) => {
        if (!cancelled) setRecords(data);
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : "Could not load delegates.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fetchRecords]);

  const toggleCategory = (category: string) => {
    setCategories((selected) =>
      selected.includes(category)
        ? selected.filter((item) => item !== category)
        : [...selected, category]
    );
  };

  const activate = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const response = await fetch("/api/estate-features", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recordType: "delegation",
          payload: {
            delegateName: name,
            delegateEmail: email,
            taskCategories: categories,
            taskInstructions: instructions,
            durationDays: Number(durationDays),
          },
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not activate delegate.");
      setName("");
      setEmail("");
      setCategories(["bill_payments"]);
      setInstructions("");
      toast({
        kind: "success",
        title: "Temporary delegate activated",
        description: "Access is limited to the selected tasks and will expire automatically.",
      });
      await load();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Could not activate delegate.";
      setError(message);
      toast({ kind: "error", title: "Delegate not activated", description: message });
    } finally {
      setSaving(false);
    }
  };

  const revoke = async (recordKey: string) => {
    try {
      const response = await fetch(
        `/api/estate-features?recordType=delegation&recordKey=${encodeURIComponent(recordKey)}`,
        { method: "DELETE" }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not revoke delegate.");
      await load();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Could not revoke delegate.";
      setError(message);
      toast({ kind: "error", title: "Delegate not revoked", description: message });
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Incapacity Mode</h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Explicitly activate a time-limited delegate for task coordination only.
          Delegates never receive vault, document, account, or payment-system access.
        </p>
      </div>

      <Card className="flex items-start gap-3 border-amber-500/30 bg-amber-500/5">
        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-500" />
        <p className="text-sm leading-relaxed">
          Activation requires your authenticated action. Missed check-ins do not
          activate delegates or unlock files. The delegate must sign in with the
          email address you authorize.
        </p>
      </Card>

      <Card>
        <form onSubmit={activate} className="space-y-4">
          <h2 className="flex items-center gap-2 font-semibold">
            <HandHeart className="size-4 text-[var(--accent-hover)]" />
            Pre-approve and activate delegate
          </h2>
          {error && <p role="alert" className="text-sm text-rose-500">{error}</p>}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="delegate-name">Delegate name</FieldLabel>
              <Input id="delegate-name" required value={name} onChange={(event) => setName(event.target.value)} />
            </div>
            <div>
              <FieldLabel htmlFor="delegate-email">Delegate account email</FieldLabel>
              <Input id="delegate-email" type="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
            </div>
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Allowed task categories</legend>
            {TASK_OPTIONS.map((option) => (
              <label key={option.value} className="flex min-h-11 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={categories.includes(option.value)}
                  onChange={() => toggleCategory(option.value)}
                  className="accent-emerald-500"
                />
                {option.label}
              </label>
            ))}
          </fieldset>
          <div>
            <FieldLabel htmlFor="delegate-instructions">
              Task instructions (no credentials or private document content)
            </FieldLabel>
            <Textarea
              id="delegate-instructions"
              rows={3}
              maxLength={1500}
              value={instructions}
              onChange={(event) => setInstructions(event.target.value)}
              placeholder="For example, coordinate hospital billing with the listed contact."
            />
          </div>
          <div className="max-w-xs">
            <FieldLabel htmlFor="delegate-duration">Auto-expire after</FieldLabel>
            <Select id="delegate-duration" value={durationDays} onChange={(event) => setDurationDays(event.target.value)}>
              <option value="1">1 day</option>
              <option value="3">3 days</option>
              <option value="7">7 days</option>
              <option value="14">14 days</option>
              <option value="30">30 days</option>
            </Select>
          </div>
          <Button type="submit" disabled={saving || categories.length === 0}>
            {saving ? "Activating..." : "Activate temporary delegate"}
          </Button>
        </form>
      </Card>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Current and past delegations</h2>
        {loading ? (
          <Skeleton className="h-40 w-full" />
        ) : records.length === 0 ? (
          <Card className="text-sm text-[var(--text-secondary)]">No delegates configured.</Card>
        ) : (
          records.map((record) => (
            <Card key={record.id} className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-semibold">{record.payload.delegateName}</h3>
                <Badge tone={record.isActive ? "emerald" : "zinc"}>
                  {record.isActive ? "Active" : "Expired or revoked"}
                </Badge>
                <span className="text-sm text-[var(--text-secondary)]">{record.payload.delegateEmail}</span>
                {record.isActive && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="ml-auto"
                    onClick={() => void revoke(record.record_key)}
                  >
                    <Trash2 className="size-4" /> Revoke
                  </Button>
                )}
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                {record.payload.taskCategories.join(", ")} · expires{" "}
                {new Date(record.payload.expiresAt).toLocaleString()}
              </p>
              {record.payload.taskInstructions && (
                <p className="whitespace-pre-wrap text-sm">{record.payload.taskInstructions}</p>
              )}
            </Card>
          ))
        )}
      </section>
    </div>
  );
}
