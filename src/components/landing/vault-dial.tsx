"use client";

import { memo, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Clock, Heart, House, Mail, Play, RotateCcw, ShieldCheck, Square, UserRound, Users } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import s from "@/app/landing.module.css";

const rest = -38;


const DialFace = memo(function DialFace() {
  return (
    <g fill="var(--surface)" stroke="var(--ink-muted)" strokeWidth=".85" strokeLinejoin="round">
      {[50, 23, 11].map(offset => (
        <g key={offset} className={s.plate} transform={`translate(0 ${offset})`}>
          <path d="M-151 0 Q-151 -6 -140 -11 L-21 -71 Q0 -81 21 -71 L140 -11 Q151 -6 151 0 V12 Q151 18 140 23 L21 83 Q0 93 -21 83 L-140 23 Q-151 18 -151 12Z" />
          <path fill="none" d="M-148 0 Q-148 6 -138 11 L-20 70 Q0 80 20 70 L138 11 Q148 6 148 0" />
        </g>
      ))}
      {[[0,-50],[-121,11],[121,11],[0,72]].map(([x,y]) => (
        <g key={y + "/" + x} transform={`translate(${x} ${y})`}>
          <ellipse rx="7" ry="3.5" /><path d="M-3 -1.5L3 1.5" />
        </g>
      ))}
      <path d="M-100 0a100 50 0 0 1 200 0v9a100 50 0 0 1-200 0Z" />
      <ellipse rx="100" ry="50" />
      <g transform="scale(1 .5)" strokeWidth="1.6">
        {Array.from({ length: 48 }, (_, i) => <path key={i} d={i % 4 ? "M0 -94v6" : "M0 -94v14"} transform={`rotate(${i * 7.5})`} />)}
      </g>
      <path d="M-70 -14a70 35 0 0 1 140 0v14a70 35 0 0 1-140 0Z" />
      <ellipse cy="-14" rx="70" ry="35" />
      <ellipse cy="-14" rx="63" ry="31.5" />
    </g>
  );
});

// Project the four corners of the grip's centre plane. Rounded strokes
// connect the top and bottom even when the handle is seen end-on.
function Grip({ angle }: { angle: number }) {
  const a = angle * Math.PI / 180;
  const x = Math.sin(a), y = -Math.cos(a);
  const body = `M${43*x} ${43*y} l${-74*x} ${-74*y} v24 l${74*x} ${74*y}Z`;
  return (
    <g transform="translate(0 -27) scale(1 .5)" strokeLinejoin="round" fill="var(--surface)">
      <path d={body} stroke="var(--accent)" strokeWidth="33" />
      <path d={body} stroke="var(--surface)" strokeWidth="30" />
      <g transform={`rotate(${angle})`}>
        <rect x="-15" y="-58" width="30" height="104" rx="15" stroke="var(--accent)" strokeWidth="1.6" />
        <circle cy="-43" r="5" fill="var(--accent)" />
      </g>
    </g>
  );
}

function useDialSpring(target: number) {
  const [angle, setAngle] = useState(rest);
  const spring = useRef({ position: rest, speed: 0 });
  useEffect(() => {
    const state = spring.current;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let last = performance.now();
    let frame: number;
    function draw(now: number) {
      const dt = Math.min(.032, (now - last) / 1000);
      last = now;
      state.speed += (100 * (target - state.position) - 18 * state.speed) * dt;
      state.position += state.speed * dt;
      if (reduced.matches || (Math.abs(target - state.position) < .05 && Math.abs(state.speed) < .1)) {
        state.position = target;
        state.speed = 0;
      } else {
        frame = requestAnimationFrame(draw);
      }
      setAngle(state.position);
    }
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [target]);
  return angle;
}

const choices = [
  { label: "Document", icons: [ShieldCheck, House, Mail], options: ["Life insurance policy", "Property deed", "Personal letter"] },
  { label: "Recipient", icons: [Heart, UserRound, Users], options: ["My partner", "My child", "A close friend"] },
  { label: "Wait after approval", icons: [Clock, Clock, Clock], options: ["24 hours", "48 hours", "7 days"] },
];

const stages = ["Sealed", "Waiting", "Released"];
const stepAngle = 360 / stages.length;
const cycle = (n: number) => ((n % stages.length) + stages.length) % stages.length;

export function VaultDial() {
  const [answers, setAnswers] = useState([0, 0, 1]);
  const [turn, setTurn] = useState(0);
  const [playing, setPlaying] = useState(false);
  const drag = useRef<{ startX: number; startTurn: number; moved: boolean } | null>(null);
  const rotation = useDialSpring(rest + turn * stepAngle);
  const stage = cycle(Math.round(turn));
  const [record, person, wait] = choices.map(({ options }, i) => options[answers[i]].toLowerCase());
  const recipient = person.replace(/^my /, "your ");
  const outcome = [
    `Only you can open your ${record}. A missed check-in alone won’t give ${recipient} access.`,
    `Your verifiers approved the request. Your ${record} stays sealed for ${wait}. You can still cancel.`,
    `After the wait, access is granted. ${recipient.charAt(0).toUpperCase() + recipient.slice(1)} can open your ${record}. Your other files stay private.`,
  ];

  // Each lap starts with a sealed record and ends at the same physical angle.
  useEffect(() => {
    if (!playing) return;
    let advances = 0;
    const timer = window.setInterval(() => {
      setTurn(value => value + 1);
      if (++advances === stages.length) setPlaying(false);
    }, 4800);
    return () => window.clearInterval(timer);
  }, [playing]);

  function advance(by: number) {
    setPlaying(false);
    setTurn(value => Math.round(value) + by);
  }

  function seal() {
    setPlaying(false);
    setTurn(value => Math.round(value / stages.length) * stages.length);
  }

  return (
    <>
      <div>
        <div className={s.kicker}>Try it yourself</div>
        <h2 id="plan-heading">Who could open this file?</h2>
        <p className={s.planHint}>This example covers a request for one file. Choose the file and recipient, then turn the dial to see when access changes. Your choices aren’t saved.</p>
        <div className={s.steps}>
          {choices.map(({ label, options, icons }, i) => {
            const Icon = icons[answers[i]];
            return (
              <Select key={label} value={String(answers[i])} onValueChange={value => {
                setAnswers(values => values.map((answer, index) => index === i ? Number(value) : answer));
                setPlaying(false);
              }}>
                <SelectTrigger className={s.choice} aria-label={label}>
                  <Icon aria-hidden size={21} strokeWidth={1.5} />
                  <span><small>{label}</small>{options[answers[i]]}</span>
                </SelectTrigger>
                <SelectContent className={s.menu} aria-label={label}>
                  {options.map((option, j) => {
                    const OptionIcon = icons[j];
                    return (
                      <SelectItem key={option} value={String(j)} textValue={option} className={s.option}>
                        <OptionIcon aria-hidden size={18} strokeWidth={1.5} />
                        {option}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            );
          })}
        </div>
      </div>
      <figure className={s.dial}>
        <button type="button" className={s.instrument} aria-label="Turn dial to the next access stage" aria-describedby="dial-help"
          onPointerDown={event => {
            if (!event.isPrimary || event.button !== 0) return;
            setPlaying(false);
            event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = { startX: event.clientX, startTurn: turn, moved: false };
          }}
          onPointerMove={event => {
            const gesture = drag.current;
            if (!gesture || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
            const distance = event.clientX - gesture.startX;
            if (!gesture.moved && Math.abs(distance) < 6) return;
            gesture.moved = true;
            setTurn(gesture.startTurn + distance / (event.currentTarget.clientWidth * .28));
          }}
          onLostPointerCapture={() => setTurn(value => Math.round(value))}
          onClick={event => {
            if (!drag.current?.moved || event.detail === 0) advance(1);
            drag.current = null;
          }}
          onKeyDown={event => {
            if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
              event.preventDefault();
              advance(event.key === "ArrowRight" ? 1 : -1);
            }
            if (event.key === "Escape") seal();
          }}>
          <svg aria-hidden viewBox="0 0 400 270" fill="none">
            <g transform="translate(200 101)">
              <DialFace />
              <Grip angle={rotation} />
            </g>
          </svg>
        </button>
        <figcaption>
          <div className={s.dialControls + " de-glass de-lens"}>
            <button type="button" aria-label="Previous access stage" onClick={() => advance(-1)}><ArrowLeft size={18} aria-hidden /></button>
            <span className={s.reading}>{stage + 1} / 3 · {stages[stage]}</span>
            <button type="button" aria-label="Next access stage" onClick={() => advance(1)}><ArrowRight size={18} aria-hidden /></button>
          </div>
          <p id="dial-help">Drag left or right to see when access changes.</p>
          <div className={s.result} aria-live="polite" aria-atomic="true">
            <strong>{choices[0].options[answers[0]]} · {choices[1].options[answers[1]]} · {wait}</strong>
            <p>{outcome[stage]}</p>
          </div>
          <div className={s.tour}>
            <button type="button" onClick={() => { if (playing) setPlaying(false); else { seal(); setPlaying(true); } }}>
              {playing ? <Square size={15} aria-hidden /> : <Play size={15} aria-hidden />}
              {playing ? "Stop preview" : "Play access preview"}
            </button>
            <button type="button" onClick={() => { seal(); setAnswers([0, 0, 1]); }}><RotateCcw size={15} aria-hidden /> Reset</button>
          </div>
        </figcaption>
      </figure>
    </>
  );
}
