"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef } from "react";
import { DigitalEstateLogo } from "@/components/brand/logo";

function NavigationMotion() {
  const pathname = usePathname();
  const query = useSearchParams().toString();
  const route = pathname + (query ? "?" + query : "");
  const previous = useRef(route);
  const timeout = useRef<number | undefined>(undefined);

  useEffect(() => {
    const root = document.documentElement;
    const stop = () => {
      window.clearTimeout(timeout.current);
      root.removeAttribute("data-navigating");
    };
    const start = () => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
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
    const animation = content?.animate([{ opacity: 0.74 }, { opacity: 1 }], {
      duration: 220,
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
      <div className="estate-intro" aria-hidden>
        <DigitalEstateLogo size={48} />
      </div>
      <div className="estate-route-progress" aria-hidden />
    </>
  );
}



