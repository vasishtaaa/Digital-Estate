"use client";

import { AccessibilityControls } from "@/components/ui/accessibility-controls";

import React, { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { KeyRound, ShieldCheck, Smartphone } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  FieldLabel,
  Input,
  Skeleton,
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
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [mfaResult, setMfaResult] = useState("");

  const [fullName, setFullName] = useState("");
  const [preferredName, setPreferredName] = useState("");
  const [phone, setPhone] = useState("");

  const [mfaSetup, setMfaSetup] = useState<{
    secret: string;
    qr?: string;
  } | null>(null);
  const [totpCode, setTotpCode] = useState("");

  const [reloadKey, setReloadKey] = useState(0);
  const load = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/me")
      .then(async (res) => {
        if (cancelled) return;
        if (res.ok) {
          const json: AccountResponse = await res.json();
          setData(json);
          setFullName(json.user.full_name);
          setPreferredName(json.user.preferred_name || "");
          setPhone(json.user.phone || "");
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

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/auth/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName,
        preferredName: preferredName || null,
        phone: phone || null,
      }),
    });
    if (res.ok) {
      toast({ kind: "success", title: "Account settings updated" });
      await load();
    }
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

  const confirmMfa = async (e: React.FormEvent) => {
    e.preventDefault();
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
    await load();
  };

  const disableMfa = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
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
      await load();
    } else {
      toast({ kind: "error", title: "Check your password and use a new authenticator code." });
    }
  };

  const revokeSession = async (sessionId: string) => {
    const response = await fetch(`/api/auth/me?sessionId=${sessionId}`, { method: "DELETE" });
    if (!response.ok) throw new Error();
    toast({ kind: "success", title: "Session revoked" });
    await load();
  };

  async function signOutEverywhere() {
    const response = await fetch("/api/auth/me", { method: "DELETE" });
    if (!response.ok) throw new Error();
    router.replace("/login");
    router.refresh();
  }

  if (failed && !data) return <Callout tone="danger" heading="Could not load security settings" role="alert">
    <Button type="button" variant="secondary" onClick={() => { setFailed(false); setLoading(true); load(); }}>Try again</Button>
  </Callout>;
  if (loading || !data) return <Skeleton className="h-96 w-full" />;

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Account &amp; Security Settings
        </h1>
        <p className="text-sm text-[var(--text-secondary)] mt-1">
          Manage profile details, email verification, TOTP multi-factor authentication,
          and active login sessions.
        </p>
      </div>

      <AccessibilityControls />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <form onSubmit={saveProfile} className="space-y-4">
            <h2 className="text-base font-semibold">Profile Details</h2>
            <div>
              <FieldLabel htmlFor="sEmail">Email Address</FieldLabel>
              <div className="flex items-center gap-2">
                <Input id="sEmail" value={data.user.email} disabled />
                <Badge tone={data.user.email_verified ? "emerald" : "amber"}>
                  {data.user.email_verified ? "Verified" : "Unverified"}
                </Badge>
              </div>
            </div>
            <div>
              <FieldLabel htmlFor="sFullName">Full Name</FieldLabel>
              <Input
                id="sFullName"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <FieldLabel htmlFor="sPref">Preferred Name</FieldLabel>
                <Input
                  id="sPref"
                  value={preferredName}
                  onChange={(e) => setPreferredName(e.target.value)}
                />
              </div>
              <div>
                <FieldLabel htmlFor="sPhone">Phone</FieldLabel>
                <Input
                  id="sPhone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
            </div>
            <Button type="submit">Save Profile</Button>
          </form>
        </Card>

        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-accent" />
              Two-step verification
            </h2>
            <Badge tone={data.user.mfa_enabled ? "emerald" : "amber"}>
              {data.user.mfa_enabled ? "Enabled" : "Not Enabled"}
            </Badge>
          </div>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            Protect your vault with a standard RFC 6238 6-digit authenticator app (Google
            Authenticator, Authy, 1Password).
          </p>

          {data.user.mfa_enabled ? (
            <form className="space-y-3" onSubmit={disableMfa}>
              <FieldLabel htmlFor="disablePassword">Current password</FieldLabel>
              <Input id="disablePassword" type="password" name="password" autoComplete="current-password" required />
              <FieldLabel htmlFor="disableCode">New 6-digit authenticator code</FieldLabel>
              <OtpInput id="disableCode" name="code" required />
              <Button variant="danger" type="submit">Disable MFA</Button>
            </form>
          ) : mfaSetup ? (
            <form onSubmit={confirmMfa} className="space-y-3">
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
              <Button type="submit" className="w-full">
                <ShieldCheck className="w-4 h-4" /> Verify &amp; Enable MFA
              </Button>
            </form>
          ) : (
            <Button onClick={beginMfa}>
              <KeyRound className="w-4 h-4" /> Set Up Authenticator App
            </Button>
          )}
          {mfaResult && <Callout tone={data.user.mfa_enabled ? "success" : "warning"} role="status">{mfaResult}</Callout>}
        </Card>
      </div>

      <Card className="space-y-3">
        <h2 className="text-base font-semibold">Active Sessions</h2>
        {data.sessions.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)]">
            Managed by external auth provider.
          </p>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {data.sessions.map((s) => (
              <div
                key={s.id}
                className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono">{s.ipAddress ? `Network ····${s.ipAddress.slice(-4)}` : "Network unavailable"}</span>
                    {s.isCurrent && <Badge tone="emerald">Current Session</Badge>}
                  </div>
                  <p className="text-[var(--text-secondary)] truncate max-w-md mt-0.5">
                    {s.userAgent} • Signed in {formatDateTime(s.createdAt)}
                  </p>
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
      </Card>
      <Card className="space-y-3">
        <h2 className="font-sans text-2xl font-semibold">Password and session access</h2>
        <Link href="/forgot-password" className="inline-flex min-h-11 items-center text-accent underline">Request a password reset</Link>
        {data.sessions.length > 0 && <div><ConfirmedAction trigger={<Button type="button" variant="danger">Sign out everywhere</Button>}
          heading="Sign out on all devices?" consequence="Every active session, including this one, will end."
          confirmLabel="Sign out everywhere" typedValue="SIGN OUT" onConfirm={signOutEverywhere} /></div>}
      </Card>
    </div>
  );
}
