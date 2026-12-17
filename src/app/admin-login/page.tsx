"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { WorkspaceLoader } from "@/components/layout/workspace-loader";
import { ShieldCheck } from "lucide-react";
import { AccountAccess } from "@/components/layout/account-access";
import styles from "@/components/layout/account-access.module.css";
import { OtpInput } from "@/components/ui/otp-input";
import { PasswordInput } from "@/components/ui/password-input";
import { Button, FieldLabel, Input } from "@/components/ui/primitives";
import { useToast } from "@/components/providers/toast-provider";

export default function AdminLoginPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [mfaStep, setMfaStep] = useState(false);
  const [opening, startTransition] = useTransition();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const res = await fetch("/api/auth/admin-login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        password,
        totpCode: mfaStep ? totpCode : undefined,
      }),
    }).catch(() => null);
    if (!res) {
      setLoading(false);
      setError("Couldn’t reach DigitalEstate. Check your connection and try again.");
      return;
    }
    const data = await res.json().catch(() => ({}));
    setLoading(false);

    if (!res.ok) {
      setError(data.error || "Sign in failed.");
      return;
    }

    if (data.mfaRequired) {
      setMfaStep(true);
      toast({
        kind: "info",
        title: "Two-factor verification required",
        description: "Enter the 6-digit code from your authenticator app.",
      });
      return;
    }

    const destination = "/admin";
    startTransition(() => {
      router.push(destination);
      router.refresh();
    });
  };

  return (
    <>
      {(loading || opening) && (
        <div className="fixed inset-0 z-40 grid place-items-center bg-[var(--bg)]">
          <WorkspaceLoader label={opening ? "Authenticated. Opening administrator console…" : mfaStep ? "Verifying your code" : "Authenticating administrator"} />
        </div>
      )}
      <AccountAccess mode="login" busy={loading || opening}
        heading={mfaStep ? "Verify your sign-in" : "Administrator sign in"}
        description={mfaStep ? "Enter the six-digit code from your authenticator app." : "Restricted access for authorized DigitalEstate administrators."}>
        <form onSubmit={handleSubmit} className={styles.form}>
          {error && <div role="alert" className={styles.error}>{error}</div>}
          {mfaStep ? <div>
            <FieldLabel htmlFor="totpCode">6-Digit Authenticator Code</FieldLabel>
            <OtpInput id="totpCode" autoFocus required value={totpCode} onValueChange={setTotpCode} />
            <button type="button" className={styles.inlineLink + " mt-3 min-h-11 text-sm"} onClick={() => {
              setMfaStep(false);
              setTotpCode("");
              setError(null);
            }}>Use a different sign-in</button>
          </div> : <>
            <div>
              <FieldLabel htmlFor="email">Email address</FieldLabel>
              <Input id="email" type="email" autoComplete="username" required value={email}
                onChange={e => setEmail(e.target.value)} placeholder="name@example.com" />
            </div>
            <div>
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-sm">
                <label htmlFor="password" className="font-medium">Password</label>
                <Link href="/forgot-password" className={styles.inlineLink}>Forgot password?</Link>
              </div>
              <PasswordInput id="password" autoComplete="current-password" required
                value={password} onChange={e => setPassword(e.target.value)} />
            </div>
          </>}
          <Button type="submit" className={styles.submit} disabled={loading}>
            <ShieldCheck size={18} aria-hidden />
            {mfaStep ? "Verify & Sign In" : "Sign in as administrator"}
          </Button>
        </form>
        <div className={styles.register}>
          <Link href="/login" className={styles.inlineLink}>Return to personal sign in</Link>
        </div>
      </AccountAccess>
    </>
  );
}
