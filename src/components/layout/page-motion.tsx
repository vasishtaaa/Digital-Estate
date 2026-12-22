"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef } from "react";

function NavigationMotion() {
  const pathname = usePathname();
  const query = useSearchParams().toString();
  const route = pathname + (query ? "?" + query : "");
  const previous = useRef(pathname);
  const timeout = useRef<number | undefined>(undefined);

  useEffect(() => {
    const root = document.documentElement;
    let anchor = Math.max(0, window.scrollY);
    let compact = false;
    const onScroll = () => {
      const y = Math.max(0, window.scrollY);
      // Measure from the last change of direction to ignore small trackpad reversals.
      anchor = compact ? Math.max(anchor, y) : Math.min(anchor, y);
      const next = compact ? y > 24 && anchor - y < 10 : y > 64 && y - anchor > 16;
      if (next === compact) return;
      compact = next;
      anchor = y;
      root.toggleAttribute("data-island-compact", compact);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      root.removeAttribute("data-island-compact");
    };
  }, [pathname]);

  useEffect(() => {
    const root = document.documentElement;
    const stop = () => {
      window.clearTimeout(timeout.current);
      root.removeAttribute("data-navigating");
    };
    const start = () => {
      root.setAttribute("data-navigating", "");
      window.clearTimeout(timeout.current);
      timeout.current = window.setTimeout(stop, 5000);
    };
    const click = (event: MouseEvent) => {
      if (
        event.button !== 0 ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      const anchor =
        event.target instanceof Element
          ? event.target.closest("a[href]")
          : null;
      if (
        !(anchor instanceof HTMLAnchorElement) ||
        anchor.hasAttribute("download") ||
        (anchor.target && anchor.target !== "_self") ||
        anchor.getAttribute("aria-disabled") === "true"
      ) {
        return;
      }
      const target = new URL(anchor.href, window.location.href);
      if (target.origin !== window.location.origin || !/^https?:$/.test(target.protocol)) {
        return;
      }
      if (
        target.pathname !== window.location.pathname ||
        target.search !== window.location.search
      ) {
        start();
      }
    };
    document.addEventListener("click", click, true);
    window.addEventListener("popstate", start);
    window.addEventListener("pageshow", stop);
    return () => {
      document.removeEventListener("click", click, true);
      window.removeEventListener("popstate", start);
      window.removeEventListener("pageshow", stop);
      stop();
    };
  }, []);

  useEffect(() => {
    window.clearTimeout(timeout.current);
    document.documentElement.removeAttribute("data-navigating");
    if (previous.current === pathname) return;
    previous.current = pathname;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const content =
      document.querySelector("main") ?? document.getElementById("estate-content");
    const mobile = window.matchMedia("(max-width: 767px)").matches;
    const frames = [
      { opacity: 0.48, translate: mobile ? "0 8px" : "0 16px" },
      { opacity: 1, translate: "0 0" },
    ];
    const animation = content?.animate(frames, {
      duration: mobile ? 220 : 340,
      easing: "cubic-bezier(.2,.75,.25,1)",
    });
    return () => animation?.cancel();
  }, [pathname, route]);

  return null;
}

const edgeSurfaces = [
  ".de-entry", ".de-card", ".de-priority", ".de-nav-item", ".de-island", ".de-dialog",
  "main section", "main article", "main form", "main .divide-y > li", "main [role=tabpanel]",
].join(", ");

function usePointerAccent() {
  useEffect(() => {
    const enabled = matchMedia("(any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference) and (forced-colors: none) and (prefers-contrast: no-preference)");
    let active: HTMLElement | null = null;
    let frame = 0;
    let clientX = 0;

    function clear() {
      cancelAnimationFrame(frame);
      frame = 0;
      active?.removeAttribute("data-edge-active");
      active = null;
    }

    function draw() {
      frame = 0;
      if (!active) return;
      const rect = active.getBoundingClientRect();
      if (!rect.width) return;
      // Move only the short rule, leaving the content and native cursor untouched.
      const width = active.clientWidth;
      const length = Math.min(width * .38, 156);
      const inset = Math.min(width * .12, 24);
      const center = (clientX - rect.left) * width / rect.width;
      const start = Math.min(width - length - inset, Math.max(inset, center - length / 2));
      active.style.setProperty("--edge-x", Math.round(start) + "px");
      const size = Math.floor(length) + "px";
      if (active.style.getPropertyValue("--edge-size") !== size) active.style.setProperty("--edge-size", size);
      if (!active.hasAttribute("data-edge-active")) {
        active.setAttribute("data-edge", "");
        active.setAttribute("data-edge-active", "");
      }
    }

    function move(event: PointerEvent) {
      if (event.pointerType !== "mouse" || !(event.target instanceof Element)) {
        clear();
        return;
      }
      const surface = event.target.closest<HTMLElement>(edgeSurfaces);
      if (active !== surface) {
        clear();
        active = surface;
      }
      clientX = event.clientX;
      if (active && !frame) frame = requestAnimationFrame(draw);
    }

    const sync = () => {
      clear();
      document.removeEventListener("pointermove", move);
      if (enabled.matches) document.addEventListener("pointermove", move, { passive: true });
    };
    const events = new AbortController();
    const options = { signal: events.signal };
    sync();
    enabled.addEventListener("change", sync, options);
    document.documentElement.addEventListener("pointerleave", clear, options);
    document.addEventListener("keydown", clear, options);
    document.addEventListener("scroll", clear, { ...options, capture: true, passive: true });
    window.addEventListener("blur", clear, options);
    return () => {
      events.abort();
      document.removeEventListener("pointermove", move);
      clear();
    };
  }, []);
}

export function PageMotion() {
  usePointerAccent();
  return (
    <>
      <Suspense fallback={null}>
        <NavigationMotion />
      </Suspense>
      <div className="estate-route-progress" aria-hidden />
    </>
  );
}
