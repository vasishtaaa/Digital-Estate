"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

export function PageMotion() {
  const pathname = usePathname();
  const previous = useRef(pathname);

  useEffect(() => {
    document.documentElement.removeAttribute("data-navigating");
    if (previous.current === pathname) return;
    previous.current = pathname;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const content = document.querySelector("main") ?? document.getElementById("estate-content");
    const animation = content?.animate([{ opacity: 0.88, transform: "translateY(5px)" }, { opacity: 1, transform: "none" }], {
      duration: 220,
      easing: "cubic-bezier(.2,.8,.2,1)",
    });
    return () => animation?.cancel();
  }, [pathname]);

  return <div className="estate-route-progress" aria-hidden />;
}
