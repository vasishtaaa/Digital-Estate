import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, SlidersHorizontal } from "lucide-react";
import { DigitalEstateLogo } from "@/components/brand/logo";
import { AccessibilityControls } from "@/components/ui/accessibility-controls";
import { ThemeControl } from "./theme-control";
import styles from "./account-access.module.css";

type AccountAccessProps = {
  mode: "login" | "register";
  heading: ReactNode;
  description: string;
  children: ReactNode;
  busy?: boolean;
};

export function AccountAccess({ mode, heading, description, children, busy }: AccountAccessProps) {
  const register = mode === "register";
  const brand = (
    <Link href="/" className={styles.brand}>
      <DigitalEstateLogo />
      <span className="sr-only"> home</span>
    </Link>
  );
  const tools = (
    <div className={styles.tools}>
      <button type="button" popoverTarget="access-options" className={styles.settings} aria-label="Language and easy mode">
        <SlidersHorizontal size={18} aria-hidden />
      </button>
      <div id="access-options" popover="auto" className={styles.options}>
        <AccessibilityControls />
      </div>
      <ThemeControl />
      <Link href="/" className={styles.back}><ArrowLeft size={16} aria-hidden />Home</Link>
    </div>
  );
  return (
    <div className={styles.page} inert={busy}>
      <a className={styles.skip} href="#main">Skip to form</a>
      <main id="main" className={styles.layout}>
        <aside aria-hidden="true" className={register ? styles.album : styles.seal}>
          {register && <p>For the people<br /><em>you love.</em></p>}
        </aside>
        <div className={styles.formSide}>
          <div className={styles.panel}>
            {brand}
            <h1>{heading}</h1>
            <p className={styles.intro}>{description}</p>
            {children}
          </div>
          {tools}
        </div>
      </main>
    </div>
  );
}
