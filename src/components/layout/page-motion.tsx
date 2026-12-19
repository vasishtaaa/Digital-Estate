"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef } from "react";

function NavigationMotion() {
  const pathname = usePathname();
  const query = useSearchParams().toString();
  const route = pathname + (query ? "?" + query : "");
  const previous = useRef(route);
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
    if (previous.current === route) return;
    previous.current = route;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const content =
      document.querySelector("main") ?? document.getElementById("estate-content");
    const animation = content?.animate([{ opacity: 0.45 }, { opacity: 1 }], {
      duration: 320,
      easing: "cubic-bezier(.2,.75,.25,1)",
    });
    return () => animation?.cancel();
  }, [route]);

  return null;
}

export function PageMotion() {
  return (
    <>
      <Suspense fallback={null}>
        <NavigationMotion />
      </Suspense>
      <div className="estate-route-progress" aria-hidden />
    </>
  );
}
