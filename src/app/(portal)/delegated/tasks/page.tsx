"use client";

import { RouteLoader } from "@/components/layout/workspace-loader";
import panel from "@/app/(portal)/role.module.css";
import layout from "@/app/(portal)/dashboard/safety.module.css";

import React, { useEffect, useState } from "react";
import { AlertTriangle, Clock3, HandHeart } from "lucide-react";
import { Card } from "@/components/ui/primitives";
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

  if (loading) return <RouteLoader />;

  return (
    <div className={layout.page}>
      <header className={layout.heading}>
        <div><p>Temporary access</p><h1>{t("delegatedTasks")}</h1></div>
      </header>
      <div className={layout.review}>
      <div className={panel.queue}>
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
            <div className="flex flex-wrap items-start gap-3">
              <HandHeart className="mt-0.5 size-5 shrink-0 text-[var(--accent-hover)]" />
              <div>
                <h2 className="font-semibold">{task.estateName}</h2>
                <p className="text-sm text-[var(--text-secondary)]">
                  Authorized by {task.ownerName}
                </p>
              </div>
              <span className="ml-auto flex items-center gap-1 text-xs text-brass">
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
      <aside className={layout.guide + " de-glass"}>
        <h2>What can I do?</h2>
        <p>Follow the owner’s instructions for the listed tasks until the assignment expires. Vault records, accounts and payment credentials stay private.</p>
      </aside>
      </div>
    </div>
  );
}
