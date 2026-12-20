"use client";

import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useLayoutEffect, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { useFormStatus } from "react-dom";
import { DigitalEstateLogo } from "@/components/brand/logo";
import s from "./session-vault.module.css";

type Session = { from: string; label: string; closing: boolean; opening: boolean; attached: boolean };
const SessionContext = createContext<Dispatch<SetStateAction<Session | null>> | null>(null);

// The dialog lives above the route boundary so the real destination can appear through the door.
export function SessionVaultProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const dismiss = useCallback(() => setSession(null), []);
  const path = usePathname();
  const arrived = session && path !== session.from && (session.closing || session.opening);
  // Failed requests and MFA prompts end on the same page. Don't replay them on later navigation.
  if (session && !session.attached && !arrived) setSession(null);
  return (
    <SessionContext.Provider value={setSession}>
      {children}
      {session && (session.attached || arrived) && (
        <VaultDialog session={session} arrived={!!arrived} dismiss={dismiss} />
      )}
    </SessionContext.Provider>
  );
}

export function WorkspaceLoader({ label, closing = false, opening = false }: { label: string; closing?: boolean; opening?: boolean }) {
  const setSession = useContext(SessionContext)!;
  const from = usePathname();
  useLayoutEffect(() => {
    setSession({ from, label, closing, opening, attached: true });
    return () => setSession(current => current && { ...current, attached: false });
  }, [closing, opening, from, label, setSession]);
  return null;
}

export function SignOutLoader() {
  return <WorkspaceLoader closing label="Signing you out" />;
}

export function FormSignOut() {
  const { pending } = useFormStatus();
  return <><button disabled={pending} className="de-control px-4 font-semibold">Sign out</button>{pending && <SignOutLoader />}</>;
}

function VaultDialog({ session, arrived, dismiss }: { session: Session; arrived: boolean; dismiss: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const entrance = useRef<Promise<unknown> | null>(null);
  const [ready, setReady] = useState(false);
  const { closing, label } = session;

  useLayoutEffect(() => {
    const modal = ref.current!;
    const source = !closing && document.querySelector<HTMLElement>('[data-vault-origin]');
    const bounds = source && source.getBoundingClientRect();
    modal.showModal();
    if (bounds && bounds.width && bounds.bottom > 0 && bounds.top < innerHeight &&
        !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const camera = modal.querySelector<HTMLElement>('[data-vault-camera]')!;
      const x = bounds.left + bounds.width / 2 - modal.clientWidth / 2;
      const y = bounds.top + bounds.height / 2 - modal.clientHeight / 2;
      modal.dataset.entering = "true";
      modal.style.setProperty("--origin-x", x + "px");
      modal.style.setProperty("--origin-y", y + "px");
      modal.style.setProperty("--origin-scale", String(bounds.width / camera.offsetWidth));
      // A fast route change must not interrupt the transition from the sign-in seal.
      entrance.current = Promise.allSettled(camera.getAnimations().map(a => a.finished));
    }
    return () => {
      delete modal.dataset.entering;
      modal.close();
      // The MFA field may mount while showModal() still makes the form inert.
      if (!closing && window.location.pathname === session.from) {
        document.querySelector<HTMLInputElement>('main input[autocomplete="one-time-code"]')?.focus();
      }
    };
  }, [closing, session.from]);

  useLayoutEffect(() => {
    if (!arrived) return;
    const content = document.getElementById("estate-content")!;
    const observer = new MutationObserver(check);
    let active = true;
    async function check() {
      if (content.querySelector("[data-page-loader]")) return;
      observer.disconnect();
      await entrance.current;
      if (active) setReady(true);
    }
    observer.observe(content, { childList: true, subtree: true });
    const frame = requestAnimationFrame(check);
    // A stalled data request should leave the page's own loading/error UI accessible.
    const timeout = window.setTimeout(() => {
      observer.disconnect();
      dismiss();
    }, 6000);
    return () => {
      observer.disconnect();
      active = false;
      cancelAnimationFrame(frame);
      clearTimeout(timeout);
    };
  }, [arrived, dismiss]);

  useLayoutEffect(() => {
    if (!ready) return;
    const modal = ref.current!;
    let active = true;
    const animations = modal.getAnimations({ subtree: true }).filter(a =>
      a.effect?.getTiming().iterations !== Infinity);
    Promise.allSettled(animations.map(a => a.finished)).then(async () => {
      if (!active) return;
      if (closing && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
        await modal.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 240, fill: "forwards" }).finished.catch(() => {});
      }
      if (active) dismiss();
    });
    return () => { active = false; };
  }, [ready, closing, dismiss]);

  return (
    <dialog ref={ref} aria-label={label} className={s.modal} onCancel={event => event.preventDefault()}
      data-direction={closing ? "out" : "in"} data-ready={ready}>
      <div className={s.stage} aria-hidden="true">
        <VaultModel />
      </div>
      <div className={s.caption} role="status">
        <span>DigitalEstate</span>
        <p>{label}</p>
      </div>
    </dialog>
  );
}

export function VaultEmblem() {
  return <div className={s.miniature}><VaultModel /></div>;
}

function VaultModel() {
  return (
    <div className={s.camera} data-vault-camera>
      <div className={s.rim}>
        <div className={s.tunnel} />
        {Array.from({ length: 16 }, (_, i) => (
          <div key={i} className={s.ray} style={{ rotate: (i + .5) * 22.5 + "deg" }}>
            <span className={s.rivet} />
          </div>
        ))}
        <div className={s.door}>
          <div className={s.back}>
            {[0, 45, 90, 135].map(angle => <span key={angle} style={{ rotate: angle + "deg" }} />)}
          </div>
          {Array.from({ length: 22 }, (_, i) => (
            <span key={i} className={s.edge} style={{ transform: "translateZ(-" + (i + 1) + "px)" }} />
          ))}
          <div className={s.face}>
            {Array.from({ length: 8 }, (_, i) => (
              <div key={i} className={s.ray} style={{ rotate: i * 45 + "deg" }}>
                <span className={s.bolt} /><span className={s.guide} />
              </div>
            ))}
            <div className={s.dial}>
              {Array.from({ length: 10 }, (_, i) => (
                <div key={i} className={s.ray} style={{ rotate: i * 36 + "deg" }}>{i * 10}</div>
              ))}
            </div>
          </div>
          <div className={s.axle} />
          <div className={s.wheel}>
            {[0, 60, 120].map(angle => <span key={angle} style={{ rotate: angle + "deg" }} />)}
          </div>
          <div className={s.hub}><DigitalEstateLogo showWordmark={false} size={40} /></div>
        </div>
        <div className={s.hinge} /><div className={s.hinge} />
      </div>
    </div>
  );
}
