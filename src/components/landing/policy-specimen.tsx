"use client";

import { useState } from "react";
import { ArrowRight, LockKeyhole, LockKeyholeOpen, RotateCcw } from "lucide-react";
import s from "@/app/landing.module.css";

const stages = [
  { label: "Sealed", title: "Only Eleanor can open the policy", text: "Marcus can see that Eleanor assigned the policy to him. The contents stay private while she checks in." },
  { label: "Review", title: "Two people must verify the request", text: "Eleanor misses a check-in and her grace period ends. Marcus requests access. One verifier has approved so far, so the policy stays sealed." },
  { label: "Waiting", title: "The 48-hour wait begins", text: "Both verifiers have approved. Eleanor can still cancel the request before the policy is released." },
  { label: "Released", title: "Marcus has access for 30 days", text: "Marcus can now open the policy. The property deed Eleanor assigned to her sibling stays sealed." },
];

export function PolicySpecimen() {
  const [index, setIndex] = useState(0);
  const released = index === stages.length - 1;
  const Icon = released ? LockKeyholeOpen : LockKeyhole;
  return (
    <div className={s.story}>
      <div role="group" aria-label="Family access stages" className={s.stages}>
        {stages.map(({ label }, i) => (
          <button key={label} type="button" aria-pressed={index === i} onClick={() => setIndex(i)}>
            <span className="sr-only">{i + 1}. </span>{label}{i === stages.length - 1 && <span className="sr-only"> to Spouse</span>}
          </button>
        ))}
      </div>
      <div aria-live="polite" aria-atomic="true" className={s.storyText}>
        <h3><Icon aria-hidden size={17} />{stages[index].title}</h3>
        <p>{stages[index].text}</p>
      </div>
      <div className={s.storyActions}>
        <button className={s.next} type="button" onClick={() => setIndex((index + 1) % stages.length)}>
          {released ? <><RotateCcw size={17} aria-hidden /> Start again</> : <>Next stage <ArrowRight size={18} aria-hidden /></>}
        </button>
        {released
          ? <a href="#access-preview">Try your own example <ArrowRight size={16} aria-hidden /></a>
          : <span>Step {index + 1} of {stages.length}</span>}
      </div>
    </div>
  );
}
