"use client";

import { useEffect, useRef, useState } from "react";
import { VaultMarkPaths } from "@/components/brand/logo";
import styles from "./preloader.module.css";

export function Preloader() {
  const [done, setDone] = useState(false);
  const overlay = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const layer = overlay.current;
    if (!layer || done) return;

    // The server-rendered sequence can finish before hydration. Never replay it.
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const dismiss = () => setDone(true);
    if (motion.matches || window.scrollY > 0 || window.location.hash ||
        getComputedStyle(layer).visibility === "hidden" || !layer.offsetWidth) {
      const frame = requestAnimationFrame(dismiss);
      return () => cancelAnimationFrame(frame);
    }
    const events = new AbortController();
    const options = { signal: events.signal, passive: true };
    window.addEventListener("scroll", dismiss, options);
    window.addEventListener("keydown", dismiss, options);
    window.addEventListener("wheel", dismiss, options);
    motion.addEventListener("change", dismiss, options);
    return () => events.abort();
  }, [done]);

  if (done) return null;
  return (
    <div
      ref={overlay}
      data-intro=""
      data-playing=""
      aria-hidden="true"
      className={styles.overlay}
      onPointerDown={() => setDone(true)}
      onAnimationEnd={event => {
        if (event.target === event.currentTarget) setDone(true);
      }}
    >
      <div className={styles.brand}>
        <div className={styles.emblem}>
          <svg className={styles.mark} viewBox="0 0 64 64" fill="url(#intro-gold)">
            <defs>
              <linearGradient id="intro-gold" x1="0" y1="0" x2=".85" y2="1" gradientUnits="objectBoundingBox">
                <stop stopColor="#9c6129" />
                <stop offset=".24" stopColor="#ffe9b7" />
                <stop offset=".42" stopColor="#ba8146" />
                <stop offset=".57" stopColor="#fff3d8" />
                <stop offset=".82" stopColor="#dbae72" />
                <stop offset="1" stopColor="#976339" />
              </linearGradient>
            </defs>
            <VaultMarkPaths />
          </svg>
          <svg className={styles.rim} viewBox="-64 -64 128 128" fill="none" stroke="url(#intro-gold)">
            <circle r="61" strokeWidth=".7" />
            <circle r="57" strokeWidth="3" />
            <circle r="51" pathLength="60" strokeDasharray=".18 .82" strokeWidth="4" />
            <circle r="45" strokeWidth=".7" />
          </svg>
          <svg className={styles.wheel} viewBox="-64 -64 128 128" fill="none" stroke="url(#intro-gold)">
            <circle r="34" strokeWidth="5" />
            <circle r="39" strokeWidth=".75" />
            <path d="M0 -34V0L29.45 17M0 0L-29.45 17" strokeWidth="6" strokeLinecap="round" />
            <circle r="9" fill="#1e1611" strokeWidth="3" />
            <circle r="5" fill="url(#intro-gold)" />
          </svg>
        </div>
        <div className={styles.name} dir="ltr">DigitalEstate</div>
      </div>
    </div>
  );
}
