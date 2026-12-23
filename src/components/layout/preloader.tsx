"use client";

import { useCallback, useState } from "react";
import { VaultMarkPaths } from "@/components/brand/logo";
import { drawGlass } from "./glass";
import styles from "./preloader.module.css";

export function Preloader() {
  const [done, setDone] = useState(false);
  // Submit shader compilation as soon as React attaches the canvas, before
  // passive effects and hydration of the below-fold interactive sections.
  const canvas = useCallback((surface: HTMLCanvasElement | null) => {
    if (!surface) return;
    const layer = surface.closest<HTMLElement>("[data-intro]");
    if (!layer?.offsetWidth) return;
    const dismiss = () => setDone(true);
    if (window.scrollY > 0 || window.location.hash || getComputedStyle(layer).visibility === "hidden") {
      const frame = requestAnimationFrame(dismiss);
      return () => cancelAnimationFrame(frame);
    }
    // The canvas must have layout before WebGL creates its drawing buffer.
    const resolution = Math.min(480, Math.ceil((surface.clientWidth || 360) * 1.35));
    surface.width = surface.height = resolution;
    const events = new AbortController();
    const options = { signal: events.signal, passive: true };
    window.addEventListener("scroll", dismiss, options);
    window.addEventListener("wheel", dismiss, options);
    window.addEventListener("keydown", dismiss, options);
    window.matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", dismiss, options);

    // Start the original CSS choreography and the shader on the same frame.
    const begin = () => {
      if (!layer.offsetWidth || getComputedStyle(layer).visibility === "hidden") return;
      layer.setAttribute("data-playing", "");
      return layer.getAnimations()[0];
    };
    const release = drawGlass(surface, begin);
    if (!release) begin(); // Preserve the existing vector fallback without WebGL.
    return () => {
      events.abort();
      layer.removeAttribute("data-playing");
      release?.();
    };
  }, []);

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
