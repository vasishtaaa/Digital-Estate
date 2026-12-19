"use client";

import { SignOutLoader } from "@/components/layout/session-vault";
import { RouteLoader } from "@/components/layout/workspace-loader";
import layout from "../safety.module.css";
import styles from "../account.module.css";

import { AccessibilityControls } from "@/components/ui/accessibility-controls";

import React, { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, KeyRound, ShieldCheck, Smartphone } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  FieldLabel,
  Input,
} from "@/components/ui/primitives";
import { useToast } from "@/components/providers/toast-provider";
import { ConfirmedAction } from "@/components/estate/confirmed-action";
import { Callout } from "@/components/ui/callout";
import { CopyButton } from "@/components/ui/copy-button";
import { OtpInput } from "@/components/ui/otp-input";
import { formatDateTime } from "@/lib/utils";

interface AccountResponse {
  user: {
    id: string;
    email: string;
    full_name: string;
    preferred_name: string | null;
    phone: string | null;
    email_verified: boolean;
    mfa_enabled: boolean;
  };
  sessions: Array<{
    id: string;
    userAgent: string;
    ipAddress: string;
    createdAt: string;
    expiresAt: string;
    isCurrent: boolean;
  }>;
}

export default function AccountSettingsPage() {
  const { toast } = useToast();
  const router = useRouter();
  const [data, setData] = useState<AccountResponse | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [mfaResult, setMfaResult] = useState("");

  const [busy, setBusy] = useState<"profile" | "mfa" | null>(null);
  const [fullName, setFullName] = useState("");
  const [preferredName, setPreferredName] = useState("");
  const [phone, setPhone] = useState("");

  const [mfaSetup, setMfaSetup] = useState<{
    secret: string;
    qr?: string;
  } | null>(null);
  const [totpCode, setTotpCode] = useState("");

  const [reloadKey, setReloadKey] = useState(0);
  const initialized = React.useRef(false);
  const load = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/me")
      .then(async (res) => {
        if (cancelled) return;
        if (res.ok) {
          const json: AccountResponse = await res.json();
          if (cancelled) return;
          setData(json);
          if (!initialized.current) {
            setFullName(json.user.full_name);
            setPreferredName(json.user.preferred_name || "");
            setPhone(json.user.phone || "");
            initialized.current = true;
          }
          setFailed(false);
        } else setFailed(true);
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) { setFailed(true); setLoading(false); }
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  useEffect(() => {
    if (!loading && window.location.hash) document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
  }, [loading]);

  async function perform(kind: "profile" | "mfa", action: () => Promise<void>) {
    if (busy) return;
    setBusy(kind);
    try {
      await action();
    } catch {
      toast({ kind: "error", title: kind === "profile" ? "Profile changes weren’t confirmed" : "Could not confirm verification settings", description: "Check your connection and try again." });
    } finally {
      setBusy(null);
    }
  }

  const saveProfile = async () => {
    const res = await fetch("/api/auth/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName,
        preferredName: preferredName || null,
        phone: phone || null,
      }),
    });
    if (!res.ok) {
      toast({ kind: "error", title: "Profile wasn’t saved", description: "Check your name and phone number and try again." });
      return;
    }
    const { user } = await res.json();
    setData(current => current && { ...current, user: { ...current.user, ...user } });
    setFullName(user.full_name);
    setPreferredName(user.preferred_name ?? "");
    setPhone(user.phone ?? "");
    toast({ kind: "success", title: "Account settings updated" });
    router.refresh();
  };

  const beginMfa = async () => {
    const res = await fetch("/api/auth/mfa", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "begin" }),
    });
    if (!res.ok) {
      toast({ kind: "error", title: "Could not start two-step setup" });
      return;
    }
    const { secret, otpauthUri } = await res.json();
    const qr = await import("qrcode").then(({ toDataURL }) => toDataURL(otpauthUri, { width: 180, margin: 2 })).catch(() => undefined);
    setMfaSetup({ secret, qr });
  };

  const confirmMfa = async () => {
    const res = await fetch("/api/auth/mfa", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "confirm", code: totpCode }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast({ kind: "error", title: "MFA verification failed", description: json.error });
      return;
    }
    setMfaSetup(null);
    setTotpCode("");
    setMfaResult("Two-step verification is on.");
    toast({ kind: "success", title: "TOTP Multi-Factor Authentication enabled" });
    load();
  };

  const disableMfa = async (event: React.FormEvent<HTMLFormElement>) => {
    const form = new FormData(event.currentTarget);
    const res = await fetch("/api/auth/mfa", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "disable", password: form.get("password"), code: form.get("code") }),
    });
    if (res.ok) {
      toast({ kind: "info", title: "TOTP MFA disabled" });
      setMfaResult("Two-step verification is off.");
      setTotpCode("");
      load();
    } else {
      toast({ kind: "error", title: "Check your password and use a new authenticator code." });
    }
  };

  const revokeSession = async (sessionId: string) => {
    const response = await fetch(`/api/auth/me?sessionId=${sessionId}`, { method: "DELETE" });
    if (!response.ok) throw new Error();
    toast({ kind: "success", title: "Session revoked" });
    load();
  };

  async function signOutEverywhere() {
    setSigningOut(true);
    const response = await fetch("/api/auth/me", { method: "DELETE" }).catch(() => null);
    if (!response?.ok) {
      setSigningOut(false);
      throw new Error();
    }
    router.replace("/login");
    router.refresh();
  }

  if (failed && !data) return <Callout tone="danger" heading="Could not load security settings" role="alert">
    <Button type="button" variant="secondary" onClick={() => { setFailed(false); setLoading(true); load(); }}>Try again</Button>
  </Callout>;
  if (loading || !data) return <RouteLoader />;

  return (
    <div className={layout.page}>
      {signingOut && <SignOutLoader />}
      <header className={layout.heading}>
        <div><p>Profile &amp; security</p><h1>Account settings</h1></div>
        <Link href="/dashboard/activity">Review activity <ArrowRight size={16} aria-hidden /></Link>
      </header>
      {failed && <Callout tone="warning" role="alert">Could not refresh security details. <Button onClick={load} variant="ghost">Try again</Button></Callout>}
      <nav aria-label="Settings sections" className={styles.filters + " de-glass"}>
        <a href="#profile">Profile</a><a href="#verification">Two-step verification</a>
        <a href="#preferences">Preferences</a><a href="#sessions">Sessions</a>
      </nav>
      <div className={styles.settings}>
        <section id="profile">
          <form onSubmit={event => { event.preventDefault(); void perform("profile", saveProfile); }}>
            <fieldset className="min-w-0 space-y-4" disabled={!!busy}>
            <h2 className="text-base font-semibold">Profile details</h2>
            <p className="text-ink-muted">Use a name the people you invite will recognize.</p>
            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <FieldLabel htmlFor="sEmail">Email Address</FieldLabel>
                <Badge tone={data.user.email_verified ? "emerald" : "amber"}>
                  {data.user.email_verified ? "Verified" : "Unverified"}
                </Badge>
              </div>
              <Input id="sEmail" value={data.user.email} readOnly />
            </div>
            <div>
              <FieldLabel htmlFor="sFullName">Full Name</FieldLabel>
              <Input
                id="sFullName" required minLength={2} maxLength={100} autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </div>
            <div className={styles.pair}>
              <div>
                <FieldLabel htmlFor="sPref">Preferred Name</FieldLabel>
                <Input
                  id="sPref" maxLength={80} autoComplete="nickname"
                  value={preferredName}
                  onChange={(e) => setPreferredName(e.target.value)}
                />
              </div>
              <div>
                <FieldLabel htmlFor="sPhone">Phone</FieldLabel>
                <Input
                  id="sPhone" type="tel" autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
            </div>
            <Button type="submit" loading={busy === "profile"}>Save Profile</Button>
            </fieldset>
          </form>
        </section>

        <div className="space-y-6">
        <Card id="verification" material="glass" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-accent" />
              Two-step verification
            </h2>
            <Badge tone={data.user.mfa_enabled ? "emerald" : "amber"}>
              {data.user.mfa_enabled ? "Enabled" : "Not Enabled"}
            </Badge>
          </div>
          <p className="text-base text-ink-muted leading-relaxed">
            Use a six-digit code from your authenticator app alongside your password when you sign in.
          </p>

          {data.user.mfa_enabled ? (
            <form className="space-y-3" onSubmit={event => { event.preventDefault(); void perform("mfa", () => disableMfa(event)); }}>
              <FieldLabel htmlFor="disablePassword">Current password</FieldLabel>
              <Input id="disablePassword" type="password" name="password" autoComplete="current-password" required />
              <FieldLabel htmlFor="disableCode">New 6-digit authenticator code</FieldLabel>
              <OtpInput id="disableCode" name="code" required />
              <Button disabled={!!busy} variant="danger" type="submit">Disable MFA</Button>
            </form>
          ) : mfaSetup ? (
            <form onSubmit={event => { event.preventDefault(); void perform("mfa", confirmMfa); }} className="space-y-3">
              <Callout tone="info" heading="Add DigitalEstate to your authenticator">
                {mfaSetup.qr && <Image src={mfaSetup.qr} unoptimized alt="Authenticator setup QR code" width={180} height={180} />}
                <CopyButton text={mfaSetup.secret} label="Copy manual setup key" />
              </Callout>
              <div>
                <FieldLabel htmlFor="totpVerify">Enter 6-Digit Code</FieldLabel>
                <OtpInput
                  id="totpVerify"
                  required
                  value={totpCode}
                  onValueChange={setTotpCode}
                />
              </div>
              <Button disabled={!!busy} type="submit" className="w-full">
                <ShieldCheck className="w-4 h-4" /> Verify &amp; Enable MFA
              </Button>
            </form>
          ) : (
            <Button disabled={!!busy} onClick={() => void perform("mfa", beginMfa)}>
              <KeyRound className="w-4 h-4" /> Set Up Authenticator App
            </Button>
          )}
          {mfaResult && <Callout tone={data.user.mfa_enabled ? "success" : "warning"} role="status">{mfaResult}</Callout>}
        </Card>
        <section id="preferences" className="space-y-3">
          <h2>Preferences</h2>
          <p className="text-ink-muted">Choose a language or turn on Easy mode for larger text and controls.</p>
          <AccessibilityControls className="text-sm" />
        </section>
        </div>
      <section id="sessions" className="space-y-3">
        <h2 className="text-base font-semibold">Active sessions</h2>
        {data.sessions.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)]">
            Managed by external auth provider.
          </p>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {data.sessions.map((s) => (
              <div
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-3 py-4 text-sm"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono">{s.ipAddress ? `Network ····${s.ipAddress.slice(-4)}` : "Network unavailable"}</span>
                    {s.isCurrent && <Badge tone="emerald">Current Session</Badge>}
                  </div>
                  <p className="my-1 text-ink-muted">Signed in {formatDateTime(s.createdAt)}</p>
                  <details><summary className="cursor-pointer text-accent">Device details</summary><p className="mt-2 text-ink-muted">{s.userAgent}</p></details>
                </div>
                {!s.isCurrent && (
                  <ConfirmedAction trigger={<Button type="button" size="sm" variant="secondary">Sign out session</Button>}
                    heading="Sign out this session?" consequence="The other device will need to sign in again."
                    confirmLabel="Sign out session" onConfirm={() => revokeSession(s.id)} />
                )}
              </div>
            ))}
          </div>
        )}
      </section>
      <section className="space-y-3">
        <h2 className="font-sans text-2xl font-semibold">Password and session access</h2>
        <Link href="/forgot-password" className="inline-flex min-h-11 items-center text-accent underline">Request a password reset</Link>
        {data.sessions.length > 0 && <div><ConfirmedAction trigger={<Button type="button" variant="danger">Sign out everywhere</Button>}
          heading="Sign out on all devices?" consequence="Every active session, including this one, will end."
          confirmLabel="Sign out everywhere" typedValue="SIGN OUT" onConfirm={signOutEverywhere} /></div>}
      </section>
      </div>
    </div>
  );
}
