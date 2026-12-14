"use client";

import React, { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { loginDestination } from "@/lib/login-destination";
import { useRouter } from "next/navigation";
import { WorkspaceLoader } from "@/components/layout/workspace-loader";
import { ArrowLeft, Eye, EyeOff, Fingerprint, ShieldCheck } from "lucide-react";
import { DigitalEstateLogo } from "@/components/brand/logo";
import { Button, FieldLabel, Input } from "@/components/ui/primitives";
import { useToast } from "@/components/providers/toast-provider";
import { OtpInput } from "@/components/ui/otp-input";
import { ResendConfirmation } from "@/components/resend-confirmation";
import styles from "./login.module.css";

export default function LoginPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [totpCode, setTotpCode] = useState("");
  const [mfaStep, setMfaStep] = useState(false);
  const [opening, startTransition] = useTransition();
  const [loading, setLoading] = useState(false);
  const [confirmationRequired, setConfirmationRequired] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const adminIntent = useRef(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!mfaStep) {
      const submitter = (e.nativeEvent as SubmitEvent).submitter;
      adminIntent.current = submitter?.getAttribute("value") === "admin";
    }
    setLoading(true);
    setConfirmationRequired(false);
    setError(null);

    const res = await fetch("/api/auth/login", {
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
      setConfirmationRequired(data.confirmationRequired === true);
      setError(data.error || "Sign in failed.");
      return;
    }

    if (data.mfaRequired) {
      setShowPassword(false);
      setMfaStep(true);
      toast({
        kind: "info",
        title: "Two-factor verification required",
        description: "Enter the 6-digit code from your authenticator app.",
      });
      return;
    }

    if (adminIntent.current && data.user?.platform_role !== "admin") {
      toast({ kind: "info", title: "This account doesn’t have admin access" });
    }
    const destination = data.hostedDemo ? "/demo-estate" : loginDestination(
      adminIntent.current ? null : new URLSearchParams(window.location.search).get("next"),
      data.user?.platform_role === "admin" ? "/admin" : "/dashboard",
    );
    startTransition(() => {
      router.push(destination);
      router.refresh();
    });
  };

  return (
    <main id="main" className={styles.page}>
      {(loading || opening) && (
        <div className="fixed inset-0 z-40 grid place-items-center bg-[var(--bg)]">
          <WorkspaceLoader label={opening ? "Signed in. Opening your workspace..." : mfaStep ? "Verifying your code" : "Signing you in"} />
        </div>
      )}
      <div inert={loading || opening} className={`${styles.shell} de-glass`}>
        <div className={styles.formSide}>
          <header className={styles.header}>
            <Link href="/">
              <DigitalEstateLogo />
            </Link>
            <Link href="/" className={styles.back}>
              <ArrowLeft size={16} aria-hidden="true" /> Home
            </Link>
          </header>

          <div className={styles.formPanel}>
            <h1>{mfaStep ? "Verify your sign-in" : "Sign in to DigitalEstate"}</h1>
            <p className={styles.intro}>{mfaStep
              ? "Enter the six-digit code from your authenticator app."
              : "Use the email address associated with your account."}</p>
            <form onSubmit={handleSubmit} className={styles.form}>
              {error && (
                <div role="alert" className={styles.error}>
                  {error}
                </div>
              )}

              {confirmationRequired && <ResendConfirmation email={email} />}

              <div>
                <FieldLabel htmlFor="email">Email address</FieldLabel>
                <Input
                  id="email"
                  type="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setConfirmationRequired(false);
                    setError(null);
                  }}
                  placeholder="name@example.com"
                  className={styles.field}
                  disabled={mfaStep}
                />
              </div>

              <div>
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-2 text-xs">
                  <label htmlFor="password" className="text-xs font-medium text-[var(--text-secondary)]">
                    Password
                  </label>
                  <Link
                    href="/forgot-password"
                    className={styles.inlineLink}
                  >
                    Forgot password?
                  </Link>
                </div>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    spellCheck={false}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    disabled={mfaStep}
                    className={`${styles.field} ${styles.password}`}
                  />
                  <button
                    type="button"
                    className={styles.passwordToggle}
                    aria-controls="password"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword((visible) => !visible)}
                    disabled={mfaStep}
                  >
                    {showPassword ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>
              </div>

              {mfaStep && (
                <div>
                  <FieldLabel htmlFor="totpCode">6-Digit Authenticator Code</FieldLabel>
                  <OtpInput
                    id="totpCode"
                    required
                    value={totpCode}
                    onValueChange={setTotpCode}
                  />
                  <button type="button" className={`${styles.inlineLink} mt-3 min-h-11 text-sm`} onClick={() => {
                    setMfaStep(false);
                    setTotpCode("");
                    setError(null);
                  }}>Use a different sign-in</button>
                </div>
              )}

              <Button type="submit" className={styles.submit} disabled={loading}>
                {loading ? "Authenticating..." : mfaStep ? "Verify & Sign In" : "Sign In"}
              </Button>
              {!mfaStep && (
                <Button type="submit" name="workspace" value="admin" variant="secondary" className={styles.admin} disabled={loading}>
                  <ShieldCheck size={16} aria-hidden /> Sign in as admin
                </Button>
              )}
            </form>

            <div className={styles.register}>
              <p>
                New to DigitalEstate?{" "}
                <Link href="/register" className={styles.inlineLink}>
                  Create an estate account
                </Link>
              </p>
            </div>
          </div>
        </div>
        <aside className={styles.brandPanel} aria-hidden="true">
          <div className={styles.artwork}>
            <div className={`${styles.glassCard} de-glass`}>
              <Fingerprint className={styles.fingerprint} aria-hidden />
              <span className={styles.shield}><ShieldCheck size={22} aria-hidden /></span>
            </div>
          </div>
          <div className={styles.brandCopy}>
            <p>Your digital legacy,<br />in safe keeping.</p>
            <span>Organize your estate, protect private records, and plan who can access them.</span>
          </div>
        </aside>
      </div>
    </main>
  );
}
