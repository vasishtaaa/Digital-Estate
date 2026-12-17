"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, Clock3, HandHeart } from "lucide-react";
import { Card, Skeleton } from "@/components/ui/primitives";
import { useAccessibility } from "@/components/providers/accessibility-provider";
import { localeForLanguage } from "@/i18n/format";

interface DelegatedTask {
  id: string;
  estateName: string;
  ownerName: string;
  delegateName: string;
  taskCategories: string[];
  taskInstructions: string;
  expiresAt: string;
}

const CATEGORY_LABELS: Record<string, string> = {
  bill_payments: "Bill payments",
  hospital_payments: "Hospital payments",
  care_coordination: "Care coordination",
};

export default function DelegatedTasksPage() {
  const { language, t } = useAccessibility();
  const [tasks, setTasks] = useState<DelegatedTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/delegated/tasks")
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "Could not load delegated tasks.");
        if (!cancelled) setTasks(data.tasks);
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : "Could not load delegated tasks.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) return <Skeleton className="h-72 w-full" />;

  return (
    <div className="max-w-3xl space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("delegatedTasks")}</h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Temporary, owner-authorized task scope. This view never grants access
          to vault assets, files, accounts, or credentials.
        </p>
      </div>
      {error ? (
        <Card className="flex items-start gap-3">
          <div role="alert" className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 size-4 text-rose-500" />
            <p className="text-sm">{error}</p>
          </div>
        </Card>
      ) : tasks.length === 0 ? (
        <Card className="text-sm text-[var(--text-secondary)]">
          No active delegation is assigned to this account.
        </Card>
      ) : (
        tasks.map((task) => (
          <Card key={task.id} className="space-y-4">
            <div className="flex items-start gap-3">
              <HandHeart className="mt-0.5 size-5 shrink-0 text-[var(--accent-hover)]" />
              <div>
                <h2 className="font-semibold">{task.estateName}</h2>
                <p className="text-sm text-[var(--text-secondary)]">
                  Authorized by {task.ownerName}
                </p>
              </div>
              <span className="ml-auto flex items-center gap-1 text-xs text-amber-500">
                <Clock3 className="size-3.5" />
                Expires {new Date(task.expiresAt).toLocaleString(localeForLanguage(language))}
              </span>
            </div>
            <ul className="flex flex-wrap gap-2">
              {task.taskCategories.map((category) => (
                <li
                  key={category}
                  className="rounded-full border border-[var(--border)] px-3 py-1 text-xs"
                >
                  {CATEGORY_LABELS[category] ?? category}
                </li>
              ))}
            </ul>
            {task.taskInstructions && (
              <p className="whitespace-pre-wrap text-sm leading-relaxed">
                {task.taskInstructions}
              </p>
            )}
            <p className="border-t border-[var(--border)] pt-3 text-xs text-[var(--text-secondary)]">
              Scope is limited to the task categories listed above. There is no
              vault or payment-system access.
            </p>
          </Card>
        ))
      )}
    </div>
  );
}
