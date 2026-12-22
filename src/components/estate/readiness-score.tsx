"use client";

import { animate } from "animejs";
import { useLayoutEffect, useRef } from "react";
import Link from "next/link";
import { Check, Circle } from "lucide-react";
import { StatusPill } from "@/components/ui/status-pill";
import type { ReadinessReport } from "@/lib/services/readiness";

export function ReadinessScore({ report }: { report: ReadinessReport }) {
  const arc = useRef<SVGCircleElement>(null);
  const progress = useRef({ value: 0 });
  const fraction = report.maxScore > 0 ? Math.min(1, Math.max(0, report.score / report.maxScore)) : 0;

  useLayoutEffect(() => {
    const circle = arc.current;
    if (!circle) return;
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    const state = progress.current;
    const draw = () => circle.setAttribute("stroke-dashoffset", String(1 - state.value));
    if (preference.matches) {
      state.value = fraction;
      draw();
      return;
    }
    draw();
    const sweep = animate(state, {
      value: fraction, duration: matchMedia("(max-width: 767px)").matches ? 440 : 650, ease: "outCubic", onUpdate: draw,
    });
    const finish = () => sweep.complete();
    preference.addEventListener("change", finish);
    return () => {
      sweep.cancel();
      preference.removeEventListener("change", finish);
    };
  }, [fraction]);

  const next = report.breakdown.find((item) => !item.completed);

  return (
    <section aria-label="Estate readiness" className="space-y-4 rounded-xl border border-line bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 className="font-sans text-2xl font-semibold">Estate Readiness Score</h2>
        <StatusPill tone={report.score >= 70 ? "emerald" : "amber"}>{report.tier}</StatusPill>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <div className="relative grid size-28 shrink-0 place-items-center">
          <svg viewBox="0 0 120 120" className="absolute inset-0 size-full -rotate-90" aria-hidden>
            <circle cx="60" cy="60" r="53" fill="none" stroke="var(--line)" strokeWidth="6" />
            <circle cx="60" cy="60" r="53" fill="none" stroke="var(--accent)" strokeWidth="6"
              ref={arc} pathLength="1" strokeDasharray="1" strokeDashoffset={1 - fraction} />
          </svg>
          <p className="relative font-sans text-4xl font-semibold tabular-nums">{report.score}<span className="block text-center font-sans text-xs font-normal text-ink-muted">out of {report.maxScore}</span></p>
        </div>
        {next && <div className="max-w-64"><p className="text-sm font-semibold">Suggested next step</p><Link href={next.href} className="text-sm text-accent underline underline-offset-4">{next.suggestion}</Link></div>}
      </div>
      <details className="border-t border-line pt-3">
        <summary className="cursor-pointer text-sm font-semibold">Full setup checklist</summary>
        <ul className="mt-3 divide-y divide-line">
          {report.breakdown.map((item) => (
            <li key={item.id} className="flex items-start gap-2 py-2 text-sm">
              {item.completed ? <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-accent" /> : <Circle aria-hidden className="mt-0.5 size-4 shrink-0 text-ink-muted" />}
              <Link href={item.href} className="text-accent hover:underline">
                <span className="sr-only">{item.completed ? "Complete. " : "To do. "}</span>{item.label}
              </Link>
              <span className="ml-auto shrink-0 font-mono text-xs tabular-nums text-ink-muted">{item.points}/{item.maxPoints}</span>
            </li>
          ))}
        </ul>
      </details>
      <p className="text-xs text-ink-muted">{report.disclaimer}</p>
    </section>
  );
}
