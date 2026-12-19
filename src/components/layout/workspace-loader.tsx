"use client";

import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import {
  Activity, Bell, BookOpen, CircleUser, ClipboardCheck, Clock, FileHeart, FilePlus2,
  FileText, FolderLock, HandHeart, KeyRound, LayoutDashboard, Mail,
  Network, Settings, ShieldCheck, UserCheck, Users, Vault, type LucideIcon,
} from "lucide-react";
import s from "./workspace-loader.module.css";

const destinations: Record<string, [string, LucideIcon]> = {
  "/": ["Opening DigitalEstate", Vault],
  "/about": ["About DigitalEstate", BookOpen],
  "/how-it-works": ["How it works", BookOpen],
  "/security": ["Security and privacy", ShieldCheck],
  "/login": ["Opening sign-in", KeyRound],
  "/register": ["Preparing registration", CircleUser],
  "/forgot-password": ["Opening account recovery", KeyRound],
  "/reset-password": ["Preparing password reset", KeyRound],
  "/admin-login": ["Administrator sign-in", ShieldCheck],
  "/admin": ["Loading admin overview", ShieldCheck],
  "/demo": ["Preparing the demo", LayoutDashboard],
  "/demo-estate": ["Opening the demo estate", Vault],
  "/dashboard": ["Loading your estate", LayoutDashboard],
  "/dashboard/vault": ["Loading vault", FolderLock],
  "/dashboard/vault/new": ["Preparing a new asset", FilePlus2],
  "/dashboard/legacy-messages": ["Loading legacy messages", FileHeart],
  "/dashboard/beneficiaries": ["Loading beneficiaries", Users],
  "/dashboard/verifiers": ["Loading trusted verifiers", UserCheck],
  "/dashboard/trust-graph": ["Loading trust graph…", Network],
  "/dashboard/checkins": ["Loading safety check-ins", Clock],
  "/dashboard/requests": ["Loading access requests", ClipboardCheck],
  "/dashboard/notifications": ["Loading notifications", Bell],
  "/dashboard/activity": ["Loading activity", Activity],
  "/dashboard/settings": ["Loading account settings", Settings],
  "/beneficiary": ["Opening beneficiary portal", HandHeart],
  "/verifier": ["Opening verifier portal", UserCheck],
  "/invitations/accept": ["Opening invitation", Mail],
  "/delegated/tasks": ["Loading delegated tasks", ClipboardCheck],
  "/dev/ui": ["Loading interface examples", LayoutDashboard],
};

// Keep only the decorative loader for the fade. Never snapshot the underlying page or form.
export function LoadingSurface({ children, fullscreen = false }: { children: ReactNode; fullscreen?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = ref.current!;
    let painted = false;
    const frame = requestAnimationFrame(() => { painted = true; });
    return () => {
      cancelAnimationFrame(frame);
      if (!painted || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const { top, left, width, height } = node.getBoundingClientRect();
      if (!width || !height || top > innerHeight || top + height < 0) return;
      const times = new Map(node.getAnimations({ subtree: true })
        .filter(animation => animation instanceof CSSAnimation)
        .map(animation => [animation.animationName, animation.currentTime]));
      const exit = node.cloneNode(true) as HTMLElement;
      exit.inert = true;
      exit.removeAttribute("role");
      exit.setAttribute("aria-hidden", "true");
      Object.assign(exit.style, {
        position: "fixed", top: top + "px", left: left + "px", width: width + "px",
        height: height + "px", minHeight: "0", pointerEvents: "none", zIndex: "105",
        opacity: getComputedStyle(node).opacity, animation: "none",
      });
      document.body.append(exit);
      for (const animation of exit.getAnimations({ subtree: true })) {
        if (animation instanceof CSSAnimation) {
          animation.currentTime = times.get(animation.animationName) ?? 0;
        }
      }
      const fade = exit.animate([{ opacity: exit.style.opacity }, { opacity: 0 }], {
        duration: 260, easing: "ease-out", fill: "forwards",
      });
      fade.onfinish = fade.oncancel = () => exit.remove();
    };
  }, []);
  return <div ref={ref} role="status" data-page-loader className={fullscreen ? s.cover : s.surface}>{children}</div>;
}

function Dial({ children }: { children: ReactNode }) {
  return <div className={s.dial} aria-hidden="true">
    <span className={s.ticks} />
    <span className={s.orbit} />
    <span className={s.center}>{children}</span>
  </div>;
}

export function RouteLoader({ fullscreen = false }: { fullscreen?: boolean }) {
  const path = usePathname();
  const [label, Icon] = destinations[path] ?? (path.startsWith("/dashboard/vault/")
    ? ["Opening document", FileText] : ["Opening DigitalEstate", Vault]);
  return <LoadingSurface fullscreen={fullscreen}>
    <Dial><Icon size={30} strokeWidth={1.5} /></Dial>
    <p>{label}</p>
  </LoadingSurface>;
}
