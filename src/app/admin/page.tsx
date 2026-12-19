import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Activity, LayoutGrid, Shield, ShieldAlert, Users } from "lucide-react";
import { isDemoModeEnabled } from "@/lib/config";
import { Forbidden } from "@/lib/errors";
import { requireAdmin } from "@/lib/services/admin";
import { getCurrentSession } from "@/lib/services/auth";
import { AdminOverview } from "./admin-overview";
import { AdminSignOut } from "./admin-sign-out";
import styles from "./admin.module.css";

export const metadata: Metadata = { title: "Administration" };

const sections = [
  { id: "overview", label: "Overview", icon: LayoutGrid },
  { id: "accounts", label: "Accounts", icon: Users },
  { id: "misuse", label: "Misuse reports", icon: ShieldAlert },
  { id: "audit", label: "Audit events", icon: Activity },
];

export default async function AdminPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/admin-login");

  const { user } = session;
  try {
    await requireAdmin(user);
  } catch (error) {
    if (error instanceof Forbidden) redirect("/dashboard");
    throw error;
  }

  return (
    <div className={styles.workspace}>
      <a className={styles.skipLink} href="#overview">Skip to admin content</a>
      <header className={styles.topbar + " de-glass de-island de-admin-bar"}>
        <div className={styles.topbarInner}>
          <Link href="/admin" className={styles.brand}>
            <span className={styles.brandIcon}><Shield size={19} aria-hidden="true" /></span>
            <span>DigitalEstate <small>Administration</small></span>
          </Link>
          <div className="flex min-w-0 items-center gap-4">
            <span className="hidden max-w-48 truncate text-sm text-[var(--text-secondary)] sm:block">{user.full_name}</span>
            <AdminSignOut />
          </div>
        </div>
        <div className={styles.navRow}>
          <nav aria-label="Admin navigation" className={styles.navigation}>
            {sections.map(({ id, label, icon: Icon }) => (
              <a key={id} href={`#${id}`} className={styles.navigationLink}>
                <Icon size={15} aria-hidden="true" />
                {label}
              </a>
            ))}
            {isDemoModeEnabled() && (
              <Link href="/demo" className={`${styles.navigationLink} sm:ml-auto`}>
                Demo Control Panel
              </Link>
            )}
          </nav>
        </div>
      </header>

      <main id="overview" tabIndex={-1} className={styles.content}>
        <div className={styles.hero}>
          <div>
            <p className="font-semibold text-brass">Admin workspace</p>
            <h1>System Administrator Console</h1>
            <p>Manage platform accounts, review misuse reports, and monitor security events.</p>
          </div>
          {user.is_demo_account && <span className={styles.demo}>Read-only demo</span>}
        </div>
        <AdminOverview readOnly={user.is_demo_account} />
      </main>
    </div>
  );
}
