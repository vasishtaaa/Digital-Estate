"use client";

import { useLayoutEffect, useRef, useState } from "react";
import styles from "./preloader.module.css";

const MONOLITH_COLOR = "#F2DFB4";
const MONOLITH_RGB: [number, number, number] = [242, 223, 180];
const DARK_BG_RGB: [number, number, number] = [0, 0, 0];
const DARK_ACCENT_RGB: [number, number, number] = [237, 203, 138];
const LIGHT_BG_RGB: [number, number, number] = [250, 247, 239];
const LIGHT_ACCENT_RGB: [number, number, number] = [121, 80, 19];

const LEFT_ARCH_PATH = "M5 62V31A27 27 0 0 1 22.5 5.73L25 15.5A17 17 0 0 0 15 31V62Z";
const RIGHT_ARCH_PATH = "M59 62V31A27 27 0 0 0 41.5 5.73L39 15.5A17 17 0 0 1 49 31V62Z";
const KEYSTONE_PATH = "M25 2H39L35.8 13.5H28.2Z";
const KEYHOLE_FINAL_PATH = "M30 39.03a4.5 4.5 0 1 1 4 0V46H30Z";

// Millisecond timeline (~4030ms total target on routes with a visible island logo)
const T_ACT1_END = 290;
const T_ACT1_HOLD_END = 780;
const T_ACT2_END = 1150;
const T_ACT2_HOLD_END = 1580;
const T_ACT3_END = 1940;
const T_ACT3_HOLD_END = 2360;
const T_ACT4_SNAP_END = 2680;
const T_ACT4_LOCKUP_END = 3000;
const T_ACT4_HOLD_END = 3350;
const T_READY_WAIT_CAP = 1500;

const FLIGHT_DURATION = 680;
const EXIT_NO_TARGET_DURATION = 560;

// Exact analytic cubic-bezier solver for crisp velocity-coupled motion blur.
function createCubicBezier(x1: number, y1: number, x2: number, y2: number) {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;

  const sampleX = (t: number) => ((ax * t + bx) * t + cx) * t;
  const sampleY = (t: number) => ((ay * t + by) * t + cy) * t;
  const sampleDX = (t: number) => (3 * ax * t + 2 * bx) * t + cx;

  return (x: number): number => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 6; i++) {
      const err = sampleX(t) - x;
      const slope = sampleDX(t);
      if (Math.abs(err) < 1e-5) break;
      if (Math.abs(slope) < 1e-6) break;
      t = Math.min(1, Math.max(0, t - err / slope));
    }
    return sampleY(t);
  };
}

const easeWhip = createCubicBezier(0.16, 1, 0.3, 1);
const easeSnap = createCubicBezier(0.22, 1, 0.36, 1);
const easePolarity = createCubicBezier(0.22, 1, 0.36, 1);
const easeFade = createCubicBezier(0.32, 0, 0.2, 1);

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): string {
  const r = Math.round(lerp(a[0], b[0], t));
  const g = Math.round(lerp(a[1], b[1], t));
  const bl = Math.round(lerp(a[2], b[2], t));
  return `rgb(${r}, ${g}, ${bl})`;
}

function parseColor(raw: string, fallback: [number, number, number]): [number, number, number] {
  const s = raw.trim();
  if (s.startsWith("#")) {
    const hex = s.slice(1);
    if (hex.length === 3) {
      return [
        parseInt(hex[0] + hex[0], 16),
        parseInt(hex[1] + hex[1], 16),
        parseInt(hex[2] + hex[2], 16),
      ];
    }
    if (hex.length >= 6) {
      return [
        parseInt(hex.slice(0, 2), 16),
        parseInt(hex.slice(2, 4), 16),
        parseInt(hex.slice(4, 6), 16),
      ];
    }
  }
  const rgbMatch = s.match(/rgba?\((\d+)[,\s]+(\d+)[,\s]+(\d+)/i);
  if (rgbMatch) {
    return [Number(rgbMatch[1]), Number(rgbMatch[2]), Number(rgbMatch[3])];
  }
  return fallback;
}

function resolveThemeTarget(): {
  isLight: boolean;
  bgRgb: [number, number, number];
  accentRgb: [number, number, number];
} {
  const root = document.documentElement;
  const computed = getComputedStyle(root);
  const bgRaw = computed.getPropertyValue("--bg");
  const accentRaw = computed.getPropertyValue("--accent");
  const explicitTheme = root.getAttribute("data-theme");
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const inferredLight =
    explicitTheme === "light" || (explicitTheme !== "dark" && !prefersDark);
  const bgRgb = parseColor(bgRaw, inferredLight ? LIGHT_BG_RGB : DARK_BG_RGB);
  const luminance = (0.2126 * bgRgb[0] + 0.7152 * bgRgb[1] + 0.0722 * bgRgb[2]) / 255;
  const isLight = luminance > 0.5;
  const accentRgb = parseColor(accentRaw, isLight ? LIGHT_ACCENT_RGB : DARK_ACCENT_RGB);
  return { isLight, bgRgb, accentRgb };
}

function isVisibleEl(el: Element): boolean {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
}

function findIslandAnchors(): {
  island: HTMLElement | null;
  targetMark: SVGSVGElement | null;
  targetWordmark: HTMLElement | null;
} {
  const island = document.querySelector<HTMLElement>('[data-de-island="true"]');
  if (!island) return { island: null, targetMark: null, targetWordmark: null };
  const targetMark =
    Array.from(island.querySelectorAll<SVGSVGElement>('[data-de-logo-mark="true"]')).find(
      isVisibleEl
    ) ?? null;
  const targetWordmark =
    Array.from(island.querySelectorAll<HTMLElement>('[data-de-logo-wordmark="true"]')).find(
      isVisibleEl
    ) ?? null;
  return { island, targetMark, targetWordmark };
}

/**
 * Computes carrier center (cx, cy) so that SVG coordinate (svgX, svgY)
 * lands exactly on viewport coordinate (screenX, screenY).
 */
function placeSvgPoint(
  svgX: number,
  svgY: number,
  screenX: number,
  screenY: number,
  scale: number,
  angleDeg: number,
  markPx: number
): { cx: number; cy: number } {
  const pxPerUnit = (markPx / 64) * scale;
  const dx = (svgX - 32) * pxPerUnit;
  const dy = (svgY - 32) * pxPerUnit;
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const rx = dx * cos - dy * sin;
  const ry = dx * sin + dy * cos;
  return { cx: screenX - rx, cy: screenY - ry };
}

/** Applies directional SVG motion blur strictly when velocity exceeds threshold, removing filter on holds. */
function applyBlur(
  target: SVGElement,
  filterId: string,
  blurNode: SVGFEGaussianBlurElement,
  sxSvg: number,
  sySvg: number
) {
  const cx = Math.min(22, Math.max(0, sxSvg));
  const cy = Math.min(22, Math.max(0, sySvg));
  if (cx < 0.08 && cy < 0.08) {
    if (target.hasAttribute("filter")) target.removeAttribute("filter");
    return;
  }
  blurNode.setAttribute("stdDeviation", `${cx.toFixed(2)} ${cy.toFixed(2)}`);
  if (target.getAttribute("filter") !== `url(#${filterId})`) {
    target.setAttribute("filter", `url(#${filterId})`);
  }
}

export function Preloader() {
  const [done, setDone] = useState(false);

  const overlayRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const markSpacerRef = useRef<HTMLDivElement>(null);
  const wordmarkBlockRef = useRef<HTMLDivElement>(null);
  const subRowRef = useRef<HTMLDivElement>(null);

  const markCarrierRef = useRef<HTMLDivElement>(null);
  const markGroupRef = useRef<SVGGElement>(null);
  const leftPillarRef = useRef<SVGPathElement>(null);
  const rightPillarRef = useRef<SVGPathElement>(null);
  const keystoneRef = useRef<SVGPathElement>(null);
  const finalKeyholeRef = useRef<SVGPathElement>(null);

  const archBlurNodeRef = useRef<SVGFEGaussianBlurElement>(null);
  const keystoneBlurNodeRef = useRef<SVGFEGaussianBlurElement>(null);

  const coreCarrierRef = useRef<HTMLDivElement>(null);
  const coreGroupRef = useRef<SVGGElement>(null);
  const coreStemRef = useRef<SVGRectElement>(null);
  const coreBlurNodeRef = useRef<SVGFEGaussianBlurElement>(null);

  useLayoutEffect(() => {
    const root = document.documentElement;
    let rafId = 0;
    let disposed = false;
    let touchedIsland: HTMLElement | null = null;
    let touchedWordmark: HTMLElement | null = null;

    const restoreHeaderStyles = () => {
      if (touchedIsland) {
        touchedIsland.style.opacity = "";
        touchedIsland.style.transition = "";
        if (!touchedIsland.getAttribute("style")?.trim()) {
          touchedIsland.removeAttribute("style");
        }
        touchedIsland = null;
      }
      if (touchedWordmark) {
        touchedWordmark.style.opacity = "";
        touchedWordmark.style.transform = "";
        touchedWordmark.style.transition = "";
        if (!touchedWordmark.getAttribute("style")?.trim()) {
          touchedWordmark.removeAttribute("style");
        }
        touchedWordmark = null;
      }
    };

    const cancelAndRestore = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      root.removeAttribute("data-preloader-active");
      restoreHeaderStyles();
    };

    const dismissImmediately = () => {
      cancelAndRestore();
      if (overlayRef.current) {
        overlayRef.current.style.display = "none";
      }
      if (!disposed) setDone(true);
    };

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const forcedColors = window.matchMedia("(forced-colors: active)").matches;
    if (reducedMotion || forcedColors || document.body.matches(":has(:focus-visible)")) {
      dismissImmediately();
      return () => {
        disposed = true;
        cancelAndRestore();
      };
    }

    const overlay = overlayRef.current;
    const backdrop = backdropRef.current;
    const markSpacer = markSpacerRef.current;
    const wordmarkBlock = wordmarkBlockRef.current;
    const subRow = subRowRef.current;
    const markCarrier = markCarrierRef.current;
    const markGroup = markGroupRef.current;
    const leftPillar = leftPillarRef.current;
    const rightPillar = rightPillarRef.current;
    const keystone = keystoneRef.current;
    const finalKeyhole = finalKeyholeRef.current;
    const archBlurNode = archBlurNodeRef.current;
    const keystoneBlurNode = keystoneBlurNodeRef.current;
    const coreCarrier = coreCarrierRef.current;
    const coreGroup = coreGroupRef.current;
    const coreStem = coreStemRef.current;
    const coreBlurNode = coreBlurNodeRef.current;

    if (
      !overlay || !backdrop || !markSpacer || !wordmarkBlock || !subRow ||
      !markCarrier || !markGroup || !leftPillar || !rightPillar || !keystone ||
      !finalKeyhole || !archBlurNode || !keystoneBlurNode ||
      !coreCarrier || !coreGroup || !coreStem || !coreBlurNode
    ) {
      dismissImmediately();
      return () => {
        disposed = true;
        cancelAndRestore();
      };
    }

    // Activate header logo suppression, clear any remount styles, and disable CSS stall fallback.
    root.setAttribute("data-preloader-active", "true");
    overlay.style.display = "";
    overlay.style.clipPath = "";
    overlay.style.animation = "none";

    // Keyboard safety: any Tab press immediately unlocks the page and live header logo.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Tab") {
        dismissImmediately();
      }
    };
    window.addEventListener("keydown", onKeyDown, { once: true });

    let pageLoaded = document.readyState === "complete";
    const onLoad = () => {
      pageLoaded = true;
    };
    if (!pageLoaded) {
      window.addEventListener("load", onLoad, { once: true });
    }

    // Measure viewport & hero lockup dimensions dynamically.
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const isPortraitMobile = vw < 640;

    const readLockupSlot = () => {
      const r = markSpacer.getBoundingClientRect();
      const size = Math.max(32, r.width || (isPortraitMobile ? 42 : 68));
      return {
        markPx: size,
        cx: r.left + r.width / 2,
        cy: r.top + r.height / 2,
      };
    };

    let slot = readLockupSlot();
    const setCarrierBaseSize = (px: number) => {
      const sizeStr = `${px}px`;
      markCarrier.style.width = sizeStr;
      markCarrier.style.height = sizeStr;
      coreCarrier.style.width = sizeStr;
      coreCarrier.style.height = sizeStr;
    };
    setCarrierBaseSize(slot.markPx);

    const setMarkTransform = (cx: number, cy: number, scale: number, deg: number) => {
      const half = slot.markPx / 2;
      markCarrier.style.transform = `translate3d(${(cx - half).toFixed(2)}px, ${(cy - half).toFixed(2)}px, 0) scale(${scale.toFixed(4)}) rotate(${deg.toFixed(3)}deg)`;
    };

    const setCoreTransform = (cx: number, cy: number, scale: number) => {
      const half = slot.markPx / 2;
      coreCarrier.style.transform = `translate3d(${(cx - half).toFixed(2)}px, ${(cy - half).toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
    };

    // Scale constants calibrated for desktop widescreen & mobile portrait framing.
    // Act 1: colossal sweeping single pillar curve (~68% W desktop, ~84% W mobile).
    const act1TargetLen = isPortraitMobile ? vw * 0.84 : Math.min(vw * 0.66, vh * 1.02);
    const act1Scale = (act1TargetLen / 56.27) * (64 / slot.markPx);
    const act1RestAngle = -76;
    const act1StartAngle = -94;
    const act1RestPos = placeSvgPoint(15, 33.8, vw * 0.5, vh * 0.5, act1Scale, act1RestAngle, slot.markPx);
    const act1StartPos = {
      cx: act1RestPos.cx - vw * 0.34,
      cy: act1RestPos.cy + vh * 0.24,
    };

    // Act 2: monumental full vault arch (~72% H desktop, ~82% W mobile).
    const act2TargetDim = isPortraitMobile ? vw * 0.82 : Math.min(vh * 0.72, vw * 0.62);
    const act2Scale = (act2TargetDim / 60) * (64 / slot.markPx);

    // Act 3: split pull-back — cropped arch edge on left vs colossal sphere on right.
    const act3ArchScale = isPortraitMobile ? act2Scale * 0.94 : act2Scale * 0.88;
    const act3RightEdgeTarget = isPortraitMobile ? vw * 0.28 : vw * 0.26;
    // Right pillar outer edge in SVG is x=59.
    const act3ArchPos = placeSvgPoint(
      59,
      32,
      act3RightEdgeTarget,
      vh * 0.5,
      act3ArchScale,
      0,
      slot.markPx
    );

    const coreScreenX = isPortraitMobile ? vw * 0.68 : vw * 0.62;
    const coreScreenY = vh * 0.5;
    // Visual circle diameter: monumental ~146px desktop / ~82px mobile (radius 4.5 -> diameter 9 SVG units).
    const coreTargetDiameter = isPortraitMobile ? Math.min(vw * 0.22, 86) : Math.min(vh * 0.175, 152);
    const coreAct3Scale = (coreTargetDiameter / 9) * (64 / slot.markPx);
    const coreAct3Pos = placeSvgPoint(32, 35, coreScreenX, coreScreenY, coreAct3Scale, 0, slot.markPx);

    // Initial frame-0 state before first paint.
    backdrop.style.backgroundColor = "#000000";
    backdrop.style.opacity = "1";
    markGroup.setAttribute("fill", MONOLITH_COLOR);
    coreGroup.setAttribute("fill", MONOLITH_COLOR);
    coreStem.setAttribute("height", "0");
    rightPillar.style.opacity = "0";
    keystone.style.opacity = "0";
    finalKeyhole.style.opacity = "0";
    markCarrier.style.opacity = "1";
    coreCarrier.style.opacity = "0";
    wordmarkBlock.style.opacity = "0";
    wordmarkBlock.style.clipPath = "inset(0 100% 0 0)";
    subRow.style.opacity = "0";
    subRow.style.transform = "translate3d(0, 6px, 0)";
    setMarkTransform(act1StartPos.cx, act1StartPos.cy, act1Scale * 1.06, act1StartAngle);

    // State latched at Act 5 takeoff (t >= T_ACT4_HOLD_END + wait).
    interface TakeoffState {
      t0: number;
      startCx: number;
      startCy: number;
      hasTarget: boolean;
      island: HTMLElement | null;
      targetMark: SVGSVGElement | null;
      targetWordmark: HTMLElement | null;
      isLight: boolean;
      bgRgb: [number, number, number];
      accentRgb: [number, number, number];
      prevFlightCx: number;
      prevFlightCy: number;
    }

    let takeoff: TakeoffState | null = null;
    let readyWaitStart: number | null = null;
    let lastT = 0;
    let prevMarkCx = act1StartPos.cx;
    let prevMarkCy = act1StartPos.cy;
    let prevMarkAngle = act1StartAngle;
    let prevKeystoneY = -24;

    // Velocity -> SVG stdDeviation converter (caps blur tightly for crispness & GPU perf).
    const pxBlurToSvg = (pxBlur: number, scale: number) => {
      const pxPerUnit = Math.max(0.15, (slot.markPx / 64) * scale);
      return pxBlur / pxPerUnit;
    };

    const startTime = performance.now();

    const tick = (now: number) => {
      if (disposed) return;
      const t = Math.max(0, now - startTime);
      const dt = Math.max(8, t - lastT);
      lastT = t;

      // === ACT 1: Colossal Arch Macro Arrival (0 - 520ms) ===
      if (t < T_ACT1_HOLD_END) {
        const moveP = easeWhip(clamp01(t / T_ACT1_END));
        const cx = lerp(act1StartPos.cx, act1RestPos.cx, moveP);
        const cy = lerp(act1StartPos.cy, act1RestPos.cy, moveP);
        const scale = lerp(act1Scale * 1.06, act1Scale, moveP);
        const angle = lerp(act1StartAngle, act1RestAngle, moveP);

        setMarkTransform(cx, cy, scale, angle);
        rightPillar.style.opacity = "0";
        keystone.style.opacity = "0";
        finalKeyhole.style.opacity = "0";
        coreCarrier.style.opacity = "0";

        if (t < T_ACT1_END) {
          // True velocity-coupled directional blur in SVG local coordinates.
          const speedPxPerSec =
            Math.hypot(cx - prevMarkCx, cy - prevMarkCy) * (1000 / dt);
          const angSpeed = Math.abs(angle - prevMarkAngle) * (1000 / dt);
          const envelope = Math.sin(clamp01(t / T_ACT1_END) * Math.PI);
          const screenBlur = Math.min(20, (speedPxPerSec / 420 + angSpeed / 90) * envelope * 4.5);
          applyBlur(
            markGroup,
            "de-arch-blur",
            archBlurNode,
            pxBlurToSvg(screenBlur, scale),
            pxBlurToSvg(screenBlur * 0.28, scale)
          );
        } else {
          applyBlur(markGroup, "de-arch-blur", archBlurNode, 0, 0);
        }

        prevMarkCx = cx;
        prevMarkCy = cy;
        prevMarkAngle = angle;
      }

      // === ACT 2: Rotational Whip to Full Vault Arch (520 - 1060ms) ===
      else if (t < T_ACT2_HOLD_END) {
        const rawMove = clamp01((t - T_ACT1_HOLD_END) / (T_ACT2_END - T_ACT1_HOLD_END));
        const moveP = easeWhip(rawMove);

        const cx = lerp(act1RestPos.cx, vw * 0.5, moveP);
        const cy = lerp(act1RestPos.cy, vh * 0.5, moveP);
        const scale = lerp(act1Scale, act2Scale, moveP);
        const angle = lerp(act1RestAngle, 0, moveP);

        setMarkTransform(cx, cy, scale, angle);

        // Right pillar swings symmetrically around (32, 31) into place.
        const rightP = easeWhip(clamp01((t - (T_ACT1_HOLD_END + 10)) / 230));
        const rightRot = lerp(42, 0, rightP);
        const rightTx = lerp(16, 0, rightP);
        const rightTy = lerp(5, 0, rightP);
        rightPillar.style.opacity = String(clamp01(rightP * 4.5));
        rightPillar.style.transform = `translate(${rightTx.toFixed(2)}px, ${rightTy.toFixed(2)}px) rotate(${rightRot.toFixed(2)}deg)`;

        // Keystone locks straight down into crown with pure vertical smear.
        const keyRaw = clamp01((t - (T_ACT1_HOLD_END + 65)) / 185);
        const keyP = easeSnap(keyRaw);
        const keyY = lerp(-24, 0, keyP);
        keystone.style.opacity = String(clamp01(keyRaw * 6));
        keystone.style.transform = `translate(0px, ${keyY.toFixed(2)}px)`;
        finalKeyhole.style.opacity = "0";
        coreCarrier.style.opacity = "0";

        if (t < T_ACT2_END) {
          const env = Math.sin(rawMove * Math.PI);
          const angVel = Math.abs(angle - prevMarkAngle) * (1000 / dt);
          const blurMain = Math.min(18, (angVel / 65 + 4) * env * 1.4);
          applyBlur(
            markGroup,
            "de-arch-blur",
            archBlurNode,
            pxBlurToSvg(blurMain, scale),
            pxBlurToSvg(blurMain * 0.72, scale)
          );

          const keyVel = Math.abs(keyY - prevKeystoneY) * (1000 / dt);
          const keyBlur = keyRaw < 1 ? Math.min(18, keyVel / 18) : 0;
          applyBlur(
            keystone,
            "de-keystone-blur",
            keystoneBlurNode,
            0,
            pxBlurToSvg(keyBlur, scale)
          );
        } else {
          rightPillar.style.transform = "";
          keystone.style.transform = "";
          applyBlur(markGroup, "de-arch-blur", archBlurNode, 0, 0);
          applyBlur(keystone, "de-keystone-blur", keystoneBlurNode, 0, 0);
        }

        prevMarkCx = cx;
        prevMarkCy = cy;
        prevMarkAngle = angle;
        prevKeystoneY = keyY;
      }

      // === ACT 3: Split Pull-Back — Cropped Arch Edge vs Colossal Circle (1060 - 1580ms) ===
      else if (t < T_ACT3_HOLD_END) {
        const rawMove = clamp01((t - T_ACT2_HOLD_END) / (T_ACT3_END - T_ACT2_HOLD_END));
        const moveP = easeWhip(rawMove);

        rightPillar.style.opacity = "1";
        rightPillar.style.transform = "";
        keystone.style.opacity = "1";
        keystone.style.transform = "";
        finalKeyhole.style.opacity = "0";
        applyBlur(keystone, "de-keystone-blur", keystoneBlurNode, 0, 0);

        const cx = lerp(vw * 0.5, act3ArchPos.cx, moveP);
        const cy = lerp(vh * 0.5, act3ArchPos.cy, moveP);
        const scale = lerp(act2Scale, act3ArchScale, moveP);
        setMarkTransform(cx, cy, scale, 0);

        // Colossal solid sphere snaps sharply into right-of-center anchor.
        const coreRaw = clamp01((t - (T_ACT2_HOLD_END + 30)) / 180);
        const coreP = easeSnap(coreRaw);
        const coreScale = coreAct3Scale * lerp(0.55, 1, coreP);
        const corePos = placeSvgPoint(32, 35, coreScreenX, coreScreenY, coreScale, 0, slot.markPx);
        coreCarrier.style.opacity = String(clamp01(coreRaw * 5));
        coreStem.setAttribute("height", "0");
        setCoreTransform(corePos.cx, corePos.cy, coreScale);

        if (t < T_ACT3_END) {
          const speedX = Math.abs(cx - prevMarkCx) * (1000 / dt);
          const env = Math.sin(rawMove * Math.PI);
          const blurX = Math.min(26, (speedX / 190 + 3) * env * 1.45);
          applyBlur(markGroup, "de-arch-blur", archBlurNode, pxBlurToSvg(blurX, scale), 0);

          const coreBlur = coreRaw < 0.72 ? (1 - coreRaw / 0.72) * 3.5 : 0;
          applyBlur(
            coreGroup,
            "de-core-blur",
            coreBlurNode,
            pxBlurToSvg(coreBlur, coreScale),
            pxBlurToSvg(coreBlur, coreScale)
          );
        } else {
          applyBlur(markGroup, "de-arch-blur", archBlurNode, 0, 0);
          applyBlur(coreGroup, "de-core-blur", coreBlurNode, 0, 0);
        }

        prevMarkCx = cx;
        prevMarkCy = cy;
        prevMarkAngle = 0;
      }

      // === ACT 4: Horizontal Snap-Lock, Keyhole Morph & Razor Wordmark (1580 - 2180ms) ===
      else if (t < T_ACT4_HOLD_END || !takeoff) {
        if (t < T_ACT4_SNAP_END) {
          const rawSnap = clamp01((t - T_ACT3_HOLD_END) / (T_ACT4_SNAP_END - T_ACT3_HOLD_END));
          const snapP = easeSnap(rawSnap);

          // Arch + keystone whip horizontally straight right into the center mark slot.
          const cx = lerp(act3ArchPos.cx, vw * 0.5, snapP);
          const cy = lerp(act3ArchPos.cy, vh * 0.5, snapP);
          const scale = lerp(act3ArchScale, 1, snapP);
          setMarkTransform(cx, cy, scale, 0);

          // Sphere glides cleanly to center slot as a razor-sharp anchor and extrudes stem cleanly.
          const coreCx = lerp(coreAct3Pos.cx, vw * 0.5, snapP);
          const coreCy = lerp(coreAct3Pos.cy, vh * 0.5, snapP);
          const coreScale = lerp(coreAct3Scale, 1, snapP);
          setCoreTransform(coreCx, coreCy, coreScale);
          coreCarrier.style.opacity = "1";
          finalKeyhole.style.opacity = "0";

          // Last 140ms: smooth analytic circle -> keyhole stem extrusion.
          const stemP = easeSnap(clamp01((t - (T_ACT4_SNAP_END - 140)) / 140));
          coreStem.setAttribute("height", (stemP * 7.8).toFixed(2));

          // Tight horizontal velocity smear strictly on rushing arch (keeps bright sculptural mass; sphere stays razor-sharp).
          const speedX = Math.abs(cx - prevMarkCx) * (1000 / dt);
          const env = Math.sin(rawSnap * Math.PI);
          const blurX = Math.min(10.5, (speedX / 360 + 1.6) * env * 1.1);
          const svgBlurX = Math.min(7.5, pxBlurToSvg(blurX, scale));
          applyBlur(markGroup, "de-arch-blur", archBlurNode, svgBlurX, 0);
          applyBlur(coreGroup, "de-core-blur", coreBlurNode, 0, 0);

          prevMarkCx = cx;
          prevMarkCy = cy;
        } else {
          // Exact seam swap: restore true VaultMarkPaths keyhole inside unified markCarrier.
          applyBlur(markGroup, "de-arch-blur", archBlurNode, 0, 0);
          applyBlur(coreGroup, "de-core-blur", coreBlurNode, 0, 0);
          coreCarrier.style.opacity = "0";
          finalKeyhole.style.opacity = "1";

          // Re-measure slot cleanly once fonts settle, then glide mark left as wordmark unmasks.
          if (t - T_ACT4_SNAP_END < 24) {
            const refreshed = readLockupSlot();
            if (Math.abs(refreshed.markPx - slot.markPx) > 0.5) {
              slot = refreshed;
              setCarrierBaseSize(slot.markPx);
            } else {
              slot = refreshed;
            }
          }

          const glideP = easeWhip(clamp01((t - T_ACT4_SNAP_END) / 210));
          const cx = lerp(vw * 0.5, slot.cx, glideP);
          const cy = lerp(vh * 0.5, slot.cy, glideP);
          setMarkTransform(cx, cy, 1, 0);

          // Razor-sharp mask wipe — zero blur, zero letterSpacing animation.
          const wordP = easeWhip(clamp01((t - (T_ACT4_SNAP_END + 10)) / 210));
          const clipRight = ((1 - wordP) * 100).toFixed(2);
          wordmarkBlock.style.opacity = "1";
          wordmarkBlock.style.clipPath = `inset(0 ${clipRight}% 0 0)`;
          wordmarkBlock.style.transform = `translate3d(${lerp(-10, 0, wordP).toFixed(2)}px, 0, 0)`;

          const subP = easeSnap(clamp01((t - (T_ACT4_LOCKUP_END - 140)) / 180));
          subRow.style.opacity = (subP * 0.84).toFixed(3);
          subRow.style.transform = `translate3d(0, ${lerp(6, 0, subP).toFixed(2)}px, 0)`;

          prevMarkCx = cx;
          prevMarkCy = cy;
        }

        // Wait cleanly for document load once minimum hold finishes (capped at +1500ms).
        if (t >= T_ACT4_HOLD_END) {
          if (readyWaitStart === null) readyWaitStart = t;
          if (pageLoaded || t - readyWaitStart >= T_READY_WAIT_CAP) {
            const theme = resolveThemeTarget();
            const anchors = findIslandAnchors();
            const hasTarget = anchors.targetMark !== null;
            touchedIsland = anchors.island;
            touchedWordmark = anchors.targetWordmark;

            if (hasTarget) {
              if (touchedIsland) {
                touchedIsland.style.transition = "none";
                touchedIsland.style.opacity = "0";
              }
              if (touchedWordmark) {
                touchedWordmark.style.transition = "none";
                touchedWordmark.style.opacity = "0";
                touchedWordmark.style.transform = "translate3d(-4px, 0, 0)";
              }
            }

            takeoff = {
              t0: t,
              startCx: prevMarkCx,
              startCy: prevMarkCy,
              hasTarget,
              island: anchors.island,
              targetMark: anchors.targetMark,
              targetWordmark: anchors.targetWordmark,
              isLight: theme.isLight,
              bgRgb: theme.bgRgb,
              accentRgb: theme.accentRgb,
              prevFlightCx: prevMarkCx,
              prevFlightCy: prevMarkCy,
            };
          }
        }
      }

      // === ACT 5: Polarity Flip & Pixel-Exact Dynamic Island FLIP Flight ===
      if (takeoff) {
        const ft = t - takeoff.t0;

        // Cleanly retract lockup wordmark & sub-label to the left (NO blur).
        const retractP = easeSnap(clamp01(ft / 95));
        wordmarkBlock.style.opacity = String(1 - retractP);
        wordmarkBlock.style.clipPath = `inset(0 ${(retractP * 100).toFixed(2)}% 0 0)`;
        wordmarkBlock.style.transform = `translate3d(${(-retractP * 10).toFixed(2)}px, 0, 0)`;
        subRow.style.opacity = String((1 - retractP) * 0.84);

        if (takeoff.hasTarget && takeoff.targetMark) {
          // Theme-aware backdrop polarity shift (zero dark flash on light #FAF7EF!).
          if (takeoff.isLight) {
            const flipP = easePolarity(clamp01(ft / 300));
            backdrop.style.backgroundColor = lerpRgb(DARK_BG_RGB, takeoff.bgRgb, flipP);
            const fadeOutP = easeFade(clamp01((ft - 300) / 180));
            backdrop.style.opacity = String(1 - fadeOutP);
          } else {
            const fadeOutP = easeFade(clamp01((ft - 70) / 310));
            backdrop.style.opacity = String(1 - fadeOutP);
          }

          // Fade floating island container smoothly with ZERO transform (keeps targetMark rect locked!).
          if (takeoff.island) {
            const islP = easeSnap(clamp01((ft - 80) / 280));
            takeoff.island.style.opacity = String(islP);
          }

          // Re-measure live header mark rect directly to absorb any font/width settle.
          const targetRect = takeoff.targetMark.getBoundingClientRect();
          if (targetRect.width <= 0 || targetRect.height <= 0) {
            dismissImmediately();
            return;
          }
          const endCx = targetRect.left + targetRect.width / 2;
          const endCy = targetRect.top + targetRect.height / 2;
          const endScale = targetRect.width / slot.markPx;

          // FLIP flight delayed 35ms after wordmark starts retracting for crisp handoff.
          const flightRaw = clamp01((ft - 35) / FLIGHT_DURATION);
          const flightP = easeWhip(flightRaw);

          const curCx = lerp(takeoff.startCx, endCx, flightP);
          const curCy = lerp(takeoff.startCy, endCy, flightP);
          const curScale = lerp(1, endScale, flightP);
          setMarkTransform(curCx, curCy, curScale, 0);

          // Morph Vault Mark fill smoothly from champagne monolith -> live --accent (#EDCB8A dark / #795013 light).
          const colorP = easePolarity(clamp01((ft - 20) / (takeoff.isLight ? 320 : 420)));
          markGroup.setAttribute("fill", lerpRgb(MONOLITH_RGB, takeoff.accentRgb, colorP));

          // Jewel-sharp directional flight blur along dominant travel axis; cleared well before landing.
          if (flightRaw > 0 && flightRaw < 0.52) {
            const vx = Math.abs(curCx - takeoff.prevFlightCx) * (1000 / dt);
            const vy = Math.abs(curCy - takeoff.prevFlightCy) * (1000 / dt);
            const speed = Math.hypot(vx, vy);
            const env = Math.sin((flightRaw / 0.52) * Math.PI);
            const maxBlurPx = isPortraitMobile || takeoff.isLight ? 1.5 : 2.1;
            const mag = Math.min(maxBlurPx, (speed / 580) * env * maxBlurPx);
            const blurX = speed > 1 ? mag * (vx / speed) : 0;
            const blurY = speed > 1 ? mag * (vy / speed) : 0;
            applyBlur(
              markGroup,
              "de-arch-blur",
              archBlurNode,
              Math.min(2.2, pxBlurToSvg(blurX, curScale)),
              Math.min(2.2, pxBlurToSvg(blurY, curScale))
            );
          } else {
            applyBlur(markGroup, "de-arch-blur", archBlurNode, 0, 0);
          }

          takeoff.prevFlightCx = curCx;
          takeoff.prevFlightCy = curCy;

          // Cross-reveal live island wordmark as the mark approaches home.
          if (takeoff.targetWordmark) {
            const wmP = easeSnap(clamp01((ft - 330) / 210));
            takeoff.targetWordmark.style.opacity = String(wmP);
            takeoff.targetWordmark.style.transform = `translate3d(${lerp(-4, 0, wmP).toFixed(2)}px, 0, 0)`;
          }

          // Exact seam handoff on landing frame (zero overlap, zero gap!).
          if (ft >= 35 + FLIGHT_DURATION) {
            const finalRect = takeoff.targetMark.getBoundingClientRect();
            const fCx = finalRect.left + finalRect.width / 2;
            const fCy = finalRect.top + finalRect.height / 2;
            const fScale = finalRect.width / slot.markPx;
            setMarkTransform(fCx, fCy, fScale, 0);
            markGroup.setAttribute("fill", lerpRgb(MONOLITH_RGB, takeoff.accentRgb, 1));
            applyBlur(markGroup, "de-arch-blur", archBlurNode, 0, 0);

            // Swap live mark ON and flying mark OFF in the exact same JS turn/frame.
            root.removeAttribute("data-preloader-active");
            overlay.style.display = "none";
            restoreHeaderStyles();
            setDone(true);
            return;
          }
        } else {
          // No visible island target (<360px / non-public routes): clean editorial curtain exit.
          if (takeoff.isLight) {
            const flipP = easePolarity(clamp01(ft / 240));
            backdrop.style.backgroundColor = lerpRgb(DARK_BG_RGB, takeoff.bgRgb, flipP);
            markGroup.setAttribute("fill", lerpRgb(MONOLITH_RGB, takeoff.accentRgb, flipP));
            const fadeP = easeFade(clamp01((ft - 220) / 200));
            backdrop.style.opacity = String(1 - fadeP);
          } else {
            const fadeP = easeFade(clamp01((ft - 80) / 320));
            backdrop.style.opacity = String(1 - fadeP);
          }

          const exitP = easeSnap(clamp01(ft / 320));
          setMarkTransform(
            takeoff.startCx,
            takeoff.startCy - exitP * 14,
            lerp(1, 0.9, exitP),
            0
          );
          markCarrier.style.opacity = String(1 - exitP);
          overlay.style.clipPath = `inset(0 0 ${(easePolarity(clamp01((ft - 120) / 300)) * 100).toFixed(2)}% 0)`;

          if (ft >= EXIT_NO_TARGET_DURATION) {
            dismissImmediately();
            return;
          }
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      window.removeEventListener("load", onLoad);
      window.removeEventListener("keydown", onKeyDown);
      cancelAndRestore();
    };
  }, []);

  if (done) return null;

  return (
    <div aria-hidden="true" className={styles.overlay} ref={overlayRef}>
      <div className={styles.backdrop} ref={backdropRef} />

      <div className={styles.lockupCenter}>
        <div className={styles.lockupRow}>
          <div className={styles.markSpacer} ref={markSpacerRef} />
          <div className={styles.wordmarkBlock} ref={wordmarkBlockRef}>
            <div className={styles.wordmark}>
              <span className={styles.brandPrimary}>Digital</span>
              <span className={styles.brandAccent}>Estate</span>
            </div>
            <div className={styles.subRow} ref={subRowRef}>
              <span className={styles.subRule} />
              <span>Legacy Vault</span>
            </div>
          </div>
        </div>
      </div>

      {/* Monumental flying Vault Mark SVG — exact VaultMarkPaths geometry */}
      <div className={styles.markCarrier} data-de-preloader-mark="true" ref={markCarrierRef}>
        <svg className={styles.markSvg} viewBox="0 0 64 64" fill="none">
          <defs>
            <filter
              id="de-arch-blur"
              filterUnits="userSpaceOnUse"
              x="-120"
              y="-120"
              width="304"
              height="304"
              colorInterpolationFilters="sRGB"
            >
              <feGaussianBlur ref={archBlurNodeRef} stdDeviation="0 0" />
            </filter>
            <filter
              id="de-keystone-blur"
              filterUnits="userSpaceOnUse"
              x="-60"
              y="-120"
              width="184"
              height="260"
              colorInterpolationFilters="sRGB"
            >
              <feGaussianBlur ref={keystoneBlurNodeRef} stdDeviation="0 0" />
            </filter>
          </defs>
          <g ref={markGroupRef} fill={MONOLITH_COLOR}>
            <path ref={leftPillarRef} className="estate-left" d={LEFT_ARCH_PATH} />
            <path ref={rightPillarRef} className={`estate-right ${styles.pillarRight}`} d={RIGHT_ARCH_PATH} />
            <path ref={keystoneRef} className={`estate-keystone ${styles.keystonePath}`} d={KEYSTONE_PATH} />
            <path ref={finalKeyholeRef} className={`estate-keyhole ${styles.keyholePath}`} d={KEYHOLE_FINAL_PATH} />
          </g>
        </svg>
      </div>

      {/* Independent solid core sphere -> keyhole anchor (Acts 3–4, stays razor-sharp on snap) */}
      <div className={styles.coreCarrier} ref={coreCarrierRef}>
        <svg className={styles.markSvg} viewBox="0 0 64 64" fill="none">
          <defs>
            <filter
              id="de-core-blur"
              filterUnits="userSpaceOnUse"
              x="-60"
              y="-60"
              width="184"
              height="184"
              colorInterpolationFilters="sRGB"
            >
              <feGaussianBlur ref={coreBlurNodeRef} stdDeviation="0 0" />
            </filter>
          </defs>
          <g ref={coreGroupRef} fill={MONOLITH_COLOR}>
            <circle cx="32" cy="35" r="4.5" />
            <rect ref={coreStemRef} x="30" y="38.2" width="4" height="0" />
          </g>
        </svg>
      </div>
    </div>
  );
}
