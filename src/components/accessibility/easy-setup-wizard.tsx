"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { useAccessibility } from "@/components/providers/accessibility-provider";
import { Button, Card } from "@/components/ui/primitives";
import type { MessageKey } from "@/i18n/messages";

const steps: Array<{
  title: MessageKey;
  description: MessageKey;
  action: MessageKey;
  href: string;
}> = [
  {
    title: "wizardStepOne",
    description: "wizardStepOneDescription",
    action: "goToVault",
    href: "/dashboard/vault/new",
  },
  {
    title: "wizardStepTwo",
    description: "wizardStepTwoDescription",
    action: "choosePeople",
    href: "/dashboard/beneficiaries",
  },
  {
    title: "wizardStepThree",
    description: "wizardStepThreeDescription",
    action: "setCheckin",
    href: "/dashboard/checkins",
  },
];

export function FirstVaultSteps() {
  const { easyMode, t } = useAccessibility();
  if (easyMode) return <p>{t("wizardStepOneDescription")}</p>;

  return (
    <ol aria-label={t("wizardTitle")}>
      {steps.map((item, index) => (
        <li key={item.title}>
          <Link href={item.href}>
            <span aria-hidden className="font-mono text-sm text-accent">0{index + 1}</span>
            <div><strong>{t(item.title)}</strong><small>{t(item.description)}</small></div>
            <ArrowRight size={17} aria-hidden />
          </Link>
        </li>
      ))}
    </ol>
  );
}

export function EasySetupWizard() {
  const { easyMode, t } = useAccessibility();
  const [step, setStep] = useState(0);
  const [finished, setFinished] = useState(false);

  if (!easyMode || finished) return null;

  const current = steps[step];

  return (
    <Card className="space-y-4 border-[var(--accent)]" aria-labelledby="easy-setup-title">
      <div>
        <h2 id="easy-setup-title" className="text-xl font-semibold">
          {t("wizardTitle")}
        </h2>
        <p className="mt-1 text-[var(--text-secondary)]">{t("wizardIntro")}</p>
      </div>
      <progress
        className="h-2 w-full accent-[var(--accent)]"
        max={steps.length}
        value={step + 1}
        aria-label={`${t("wizardStep")} ${step + 1}/${steps.length}`}
      />
      <ol className="grid gap-2 sm:grid-cols-3" aria-label={t("wizardTitle")}>
        {steps.map((item, index) => (
          <li
            key={item.title}
            aria-current={index === step ? "step" : undefined}
            className={`flex items-center gap-2 rounded-lg border p-3 ${
              index === step
                ? "border-[var(--accent)]"
                : "border-[var(--border)]"
            }`}
          >
            {index < step ? (
              <CheckCircle2 className="size-5 shrink-0 text-[var(--accent-text)]" aria-hidden="true" />
            ) : (
              <span className="grid size-6 shrink-0 place-items-center rounded-full border border-[var(--border)] text-sm">
                {index + 1}
              </span>
            )}
            <span className="font-medium">{t(item.title)}</span>
          </li>
        ))}
      </ol>
      <div aria-live="polite" aria-atomic="true" className="space-y-1">
        <p className="font-semibold">
          {t("wizardStep")} {step + 1}: {t(current.title)}
        </p>
        <p className="text-[var(--text-secondary)]">{t(current.description)}</p>
      </div>
      <div className="flex flex-wrap gap-3">
        <Link
          href={current.href}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[var(--accent)] px-4 font-semibold text-on-accent hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--text-primary)]"
        >
          {t(current.action)} <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
        {step > 0 && (
          <Button variant="secondary" onClick={() => setStep((value) => value - 1)}>
            {t("back")}
          </Button>
        )}
        {step < steps.length - 1 ? (
          <Button variant="secondary" onClick={() => setStep((value) => value + 1)}>
            {t("nextStep")}
          </Button>
        ) : (
          <Button variant="secondary" onClick={() => setFinished(true)}>
            {t("finishSetup")}
          </Button>
        )}
      </div>
    </Card>
  );
}
