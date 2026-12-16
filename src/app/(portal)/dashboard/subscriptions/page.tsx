"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ListChecks, Printer, Trash2 } from "lucide-react";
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
import { useAccessibility } from "@/components/providers/accessibility-provider";

interface Subscription {
  id: string;
  record_key: string;
  payload: {
    name: string;
    provider: string;
    amount: number;
    currency: string;
    frequency: "weekly" | "monthly" | "quarterly" | "yearly";
    nextChargeDate: string;
    cancelInstructions: string;
    cancellationPriority: "cancel_first" | "review" | "keep";
  };
}

const PRIORITY_ORDER = { cancel_first: 0, review: 1, keep: 2 };

export default function SubscriptionsPage() {
  const { t } = useAccessibility();
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [removingKey, setRemovingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recordKey, setRecordKey] = useState("");
  const [name, setName] = useState("");
  const [provider, setProvider] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("INR");
  const [frequency, setFrequency] = useState<Subscription["payload"]["frequency"]>("monthly");
  const [nextChargeDate, setNextChargeDate] = useState("");
  const [cancelInstructions, setCancelInstructions] = useState("");
  const [cancellationPriority, setCancellationPriority] =
    useState<Subscription["payload"]["cancellationPriority"]>("cancel_first");

  const fetchSubscriptions = useCallback(async () => {
    const response = await fetch("/api/estate-features?recordType=subscription");
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? t("subscriptionsLoadFailed"));
    return data.records as Subscription[];
  }, [t]);

  const load = useCallback(async () => {
    try {
      setSubscriptions(await fetchSubscriptions());
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("subscriptionsLoadFailed"));
    } finally {
      setLoading(false);
    }
  }, [fetchSubscriptions, t]);

  useEffect(() => {
    let cancelled = false;
    fetchSubscriptions()
      .then((data) => {
        if (!cancelled) setSubscriptions(data);
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : "Could not load subscriptions.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fetchSubscriptions]);

  const orderedSubscriptions = useMemo(
    () =>
      [...subscriptions].sort(
        (a, b) =>
          PRIORITY_ORDER[a.payload.cancellationPriority] -
          PRIORITY_ORDER[b.payload.cancellationPriority]
      ),
    [subscriptions]
  );

  const resetForm = () => {
    setRecordKey("");
    setName("");
    setProvider("");
    setAmount("");
    setCurrency("INR");
    setFrequency("monthly");
    setNextChargeDate("");
    setCancelInstructions("");
    setCancellationPriority("cancel_first");
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const response = await fetch("/api/estate-features", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recordType: "subscription",
          ...(recordKey ? { recordKey } : {}),
          payload: {
            name,
            provider,
            amount: Number(amount),
            currency,
            frequency,
            nextChargeDate,
            cancelInstructions,
            cancellationPriority,
          },
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? t("subscriptionSaveFailed"));
      resetForm();
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("subscriptionSaveFailed"));
    } finally {
      setSaving(false);
    }
  };

  const edit = (subscription: Subscription) => {
    setRecordKey(subscription.record_key);
    setName(subscription.payload.name);
    setProvider(subscription.payload.provider);
    setAmount(String(subscription.payload.amount));
    setCurrency(subscription.payload.currency);
    setFrequency(subscription.payload.frequency);
    setNextChargeDate(subscription.payload.nextChargeDate);
    setCancelInstructions(subscription.payload.cancelInstructions);
    setCancellationPriority(subscription.payload.cancellationPriority);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const remove = async (key: string) => {
    setRemovingKey(key);
    try {
      const response = await fetch(
        `/api/estate-features?recordType=subscription&recordKey=${encodeURIComponent(key)}`,
        { method: "DELETE" }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? t("subscriptionDeleteFailed"));
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("subscriptionDeleteFailed"));
    } finally {
      setRemovingKey(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t("subscriptionTracker")}</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {t("subscriptionDescription")}
          </p>
        </div>
        <Button type="button" variant="secondary" onClick={() => window.print()}>
          <Printer className="size-4" /> {t("printFamilyChecklist")}
        </Button>
      </div>

      <Card>
        <form onSubmit={save} className="grid gap-4 md:grid-cols-2">
          <h2 className="font-semibold md:col-span-2">
            {recordKey ? t("editRecurringPayment") : t("addRecurringPayment")}
          </h2>
          {error && <p role="alert" className="text-sm text-rose-500 md:col-span-2">{error}</p>}
          <div>
            <FieldLabel htmlFor="subscription-name">{t("subscriptionService")}</FieldLabel>
            <Input id="subscription-name" required minLength={2} maxLength={120} value={name} onChange={(event) => setName(event.target.value)} />
          </div>
          <div>
            <FieldLabel htmlFor="subscription-provider">{t("provider")}</FieldLabel>
            <Input id="subscription-provider" maxLength={120} value={provider} onChange={(event) => setProvider(event.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel htmlFor="subscription-amount">{t("amount")}</FieldLabel>
              <Input id="subscription-amount" type="number" min="0" step="0.01" required value={amount} onChange={(event) => setAmount(event.target.value)} />
            </div>
            <div>
              <FieldLabel htmlFor="subscription-currency">{t("currency")}</FieldLabel>
              <Input id="subscription-currency" minLength={3} maxLength={6} required value={currency} onChange={(event) => setCurrency(event.target.value.toUpperCase())} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel htmlFor="subscription-frequency">{t("billingFrequency")}</FieldLabel>
              <Select id="subscription-frequency" value={frequency} onChange={(event) => setFrequency(event.target.value as Subscription["payload"]["frequency"])}>
                <option value="weekly">{t("weekly")}</option>
                <option value="monthly">{t("monthly")}</option>
                <option value="quarterly">{t("quarterly")}</option>
                <option value="yearly">{t("yearly")}</option>
              </Select>
            </div>
            <div>
              <FieldLabel htmlFor="subscription-next-date">{t("nextChargeDate")}</FieldLabel>
              <Input id="subscription-next-date" type="date" value={nextChargeDate} onChange={(event) => setNextChargeDate(event.target.value)} />
            </div>
          </div>
          <div>
            <FieldLabel htmlFor="subscription-priority">{t("familyChecklistOrder")}</FieldLabel>
            <Select id="subscription-priority" value={cancellationPriority} onChange={(event) => setCancellationPriority(event.target.value as Subscription["payload"]["cancellationPriority"])}>
              <option value="cancel_first">{t("cancelFirst")}</option>
              <option value="review">{t("review")}</option>
              <option value="keep">{t("keepDoNotCancel")}</option>
            </Select>
          </div>
          <div>
            <FieldLabel htmlFor="subscription-cancel-instructions">{t("cancellationSteps")}</FieldLabel>
            <Textarea id="subscription-cancel-instructions" rows={3} maxLength={1000} value={cancelInstructions} onChange={(event) => setCancelInstructions(event.target.value)} placeholder={t("cancellationStepsPlaceholder")} />
          </div>
          <div className="flex gap-2 md:col-span-2">
            <Button type="submit" disabled={saving}>{saving ? t("saving") : recordKey ? t("saveChanges") : t("addSubscription")}</Button>
            {recordKey && <Button type="button" variant="secondary" onClick={resetForm}>{t("cancelEdit")}</Button>}
          </div>
        </form>
      </Card>

      <section className="space-y-3 print:space-y-2">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <ListChecks className="size-5 text-[var(--accent-hover)]" />
          {t("cancelTheseFirst")}
        </h2>
        {loading ? (
          <Skeleton className="h-56 w-full" />
        ) : orderedSubscriptions.length === 0 ? (
          <Card className="text-sm text-[var(--text-secondary)]">{t("noRecurringPayments")}</Card>
        ) : (
          orderedSubscriptions.map((subscription) => (
            <Card key={subscription.id} className="space-y-2 print:break-inside-avoid">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-semibold">{subscription.payload.name}</h3>
                <Badge tone={subscription.payload.cancellationPriority === "cancel_first" ? "amber" : subscription.payload.cancellationPriority === "keep" ? "zinc" : "sky"}>
                  {subscription.payload.cancellationPriority.replaceAll("_", " ")}
                </Badge>
                {subscription.payload.provider && <span className="text-sm text-[var(--text-secondary)]">{subscription.payload.provider}</span>}
                <strong className="ml-auto text-sm">
                  {subscription.payload.currency} {subscription.payload.amount.toFixed(2)} / {subscription.payload.frequency}
                </strong>
              </div>
              {subscription.payload.nextChargeDate && (
                <p className="text-xs text-[var(--text-secondary)]">Next charge: {subscription.payload.nextChargeDate}</p>
              )}
              {subscription.payload.cancelInstructions && (
                <p className="whitespace-pre-wrap text-sm">{subscription.payload.cancelInstructions}</p>
              )}
              <div className="flex gap-2 print:hidden">
                <Button type="button" size="sm" variant="secondary" onClick={() => edit(subscription)}>{t("edit")}</Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={removingKey === subscription.record_key}
                  onClick={() => void remove(subscription.record_key)}
                >
                  <Trash2 className="size-4" /> {t("remove")}
                </Button>
              </div>
            </Card>
          ))
        )}
      </section>
    </div>
  );
}
