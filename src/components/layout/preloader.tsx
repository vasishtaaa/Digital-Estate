"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { VaultMarkPaths } from "@/components/brand/logo";
import { drawGlass } from "./glass";
import styles from "./preloader.module.css";

export function Preloader() {
  const [done, setDone] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);

  useLayoutEffect(() => {
    const surface = canvas.current;
    const layer = surface?.closest<HTMLElement>("[data-intro]");
    if (done || !surface || !layer?.offsetWidth) return;
    layer.setAttribute("data-playing", "");
    const timeline = layer.getAnimations()[0];
    const release = timeline && drawGlass(surface, timeline);
    return () => {
      layer.removeAttribute("data-playing");
      release?.();
    };
  }, [done]);

  if (done) return null;
  return (
    <div
      data-intro=""
      aria-hidden="true"
      className={styles.overlay}
      onPointerDown={() => setDone(true)}
      onAnimationEnd={(event) => {
        if (event.target === event.currentTarget && !event.pseudoElement) setDone(true);
      }}
    >
      <div className={styles.carrier}>
        <canvas ref={canvas} width="480" height="480" />
        <div className={styles.fallback} />
        <svg className={styles.mark} viewBox="0 0 64 64" fill="currentColor">
          <VaultMarkPaths />
        </svg>
        <svg className={styles.door} viewBox="-32 -32 64 64" fill="none" stroke="currentColor">
          <circle r="28" strokeWidth="6" />
          <circle r="18" strokeWidth="3" />
          <circle r="6" fill="currentColor" />
          <path d="M0 0V-18M0 0L15.6 9M0 0L-15.6 9" strokeWidth="4" />
        </svg>
      </div>
      <div className={styles.name} dir="ltr">DigitalEstate</div>
    </div>
  );
}