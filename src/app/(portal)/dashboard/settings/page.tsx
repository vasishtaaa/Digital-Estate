"use client";

import React, { useCallback, useEffect, useState } from "react";
import { KeyRound, ShieldCheck, Smartphone, Trash2 } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  FieldLabel,
  Input,
  Skeleton,
} from "@/components/ui/primitives";
import { useToast } from "@/components/providers/toast-provider";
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
  const [data, setData] = useState<AccountResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const [fullName, setFullName] = useState("");
  const [preferredName, setPreferredName] = useState("");
  const [phone, setPhone] = useState("");

  const [mfaSetup, setMfaSetup] = useState<{
    secret: string;
    otpauthUri: string;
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
        }
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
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
    if (res.ok) {
      setMfaSetup(await res.json());
    }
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
      setTotpCode("");
      await load();
    } else {
      toast({ kind: "error", title: "Check your password and use a new authenticator code." });
    }
  };

  const revokeSession = async (sessionId: string) => {
    await fetch(`/api/auth/me?sessionId=${sessionId}`, { method: "DELETE" });
    toast({ kind: "success", title: "Session revoked" });
    await load();
  };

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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <form onSubmit={saveProfile} className="space-y-4">
            <h2 className="text-base font-semibold">Profile Details</h2>
            <div>
              <FieldLabel>Email Address</FieldLabel>
              <div className="flex items-center gap-2">
                <Input value={data.user.email} disabled />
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
              <Smartphone className="w-4 h-4 text-emerald-500" />
              Multi-Factor Authentication (TOTP)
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
              <Input id="disableCode" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required />
              <Button variant="danger" type="submit">Disable MFA</Button>
            </form>
          ) : mfaSetup ? (
            <form onSubmit={confirmMfa} className="space-y-3">
              <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-xs space-y-1">
                <p className="font-medium">Authenticator Secret (Base32):</p>
                <code className="block break-all text-emerald-400">
                  {mfaSetup.secret}
                </code>
              </div>
              <div>
                <FieldLabel htmlFor="totpVerify">Enter 6-Digit Code</FieldLabel>
                <Input
                  id="totpVerify"
                  required
                  maxLength={6}
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  placeholder="123456"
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
                    <span className="font-mono">{s.ipAddress}</span>
                    {s.isCurrent && <Badge tone="emerald">Current Session</Badge>}
                  </div>
                  <p className="text-[var(--text-secondary)] truncate max-w-md mt-0.5">
                    {s.userAgent} • Signed in {formatDateTime(s.createdAt)}
                  </p>
                </div>
                {!s.isCurrent && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => revokeSession(s.id)}
                  >
                    <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                    Revoke
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
