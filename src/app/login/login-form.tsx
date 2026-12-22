"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import { loginDestination } from "@/lib/login-destination";
import { useRouter, useSearchParams } from "next/navigation";
import { WorkspaceLoader } from "@/components/layout/session-vault";
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail } from "lucide-react";
import { AccountAccess } from "@/components/layout/account-access";
import { Button, FieldLabel, Input } from "@/components/ui/primitives";
import { useAccessibility } from "@/components/providers/accessibility-provider";
import { useToast } from "@/components/providers/toast-provider";
import { OtpInput } from "@/components/ui/otp-input";
import { ResendConfirmation } from "@/components/resend-confirmation";
import styles from "@/components/layout/account-access.module.css";

export default function LoginForm({ demoEnabled }: { demoEnabled: boolean }) {
  const router = useRouter();
  const invited = useSearchParams().get("next") === "/invitations/accept";
  const { t, language } = useAccessibility();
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

  const [openingDemo, setOpeningDemo] = useState(false);

  async function openDemo() {
    setOpeningDemo(true);
    setError(null);
    setConfirmationRequired(false);
    try {
      const response = await fetch("/api/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "switch_user", accountKey: "owner" }),
      });
      if (!response.ok || !(await response.json()).ok) throw new Error();
      router.replace("/dashboard");
      router.refresh();
    } catch {
      setOpeningDemo(false);
      setError("Couldn’t open the sample estate. Check that the local demo server is running and try again.");
    }
  }

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (openingDemo) return;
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

    const destination = data.hostedDemo ? "/demo-estate" : loginDestination(
      new URLSearchParams(window.location.search).get("next"),
      data.user?.platform_role === "admin" ? "/admin" : "/dashboard",
    );
    startTransition(() => {
      router.push(destination);
      router.refresh();
    });
  };

  return (
    <>
      {(loading || opening) && (
        <WorkspaceLoader opening={opening} label={opening ? "Signed in. Opening your workspace…" : mfaStep ? "Verifying your code" : "Signing you in"} />
      )}
      <AccountAccess
        mode="personal"
        busy={loading || opening || openingDemo}
        heading={mfaStep ? "Verify your sign-in" : invited ? t("signIn") : t("welcomeBack")}
        description={mfaStep
          ? "Enter the six-digit code from your authenticator app."
          : invited ? "Sign in with the email address that received your invitation." : t("signInDescription")}
      >
        <form onSubmit={handleSubmit} className={styles.form}>
          {demoEnabled && !mfaStep && !invited && (
            <div className="grid gap-1.5 text-center">
              <Button type="button" variant="outline" disabled={loading || opening || openingDemo} onClick={openDemo}>
                {openingDemo ? "Opening demo…" : "Open demo dashboard"} <ArrowRight size={17} aria-hidden />
              </Button>
              <p className="text-sm text-ink-muted">Sample estate · No sign-in required</p>
            </div>
          )}
          {error && (
            <div role="alert" className={styles.error}>
              {error}
            </div>
          )}

          {confirmationRequired && <ResendConfirmation email={email} />}

          <div>
            <FieldLabel htmlFor="email">{t("emailAddress")}</FieldLabel>
            <div className={styles.credential}>
              <Mail size={18} aria-hidden />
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
                disabled={mfaStep}
              />
            </div>
          </div>

          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-x-2 text-sm">
              <label htmlFor="password" className="text-sm font-medium text-ink">
                {t("password")}
              </label>
              <Link
                href="/forgot-password"
                className={styles.inlineLink}
              >
                {t("forgotPassword")}
              </Link>
            </div>
            <div className={styles.credential}>
              <LockKeyhole size={18} aria-hidden />
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                spellCheck={false}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={mfaStep}
                className={styles.password}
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

          <Button type="submit" className={styles.submit} disabled={loading || openingDemo}>
            {loading ? "Authenticating..." : mfaStep ? "Verify & Sign In" : language === "en" ? "Sign In" : t("signInSubmit")} <ArrowRight size={18} aria-hidden />
          </Button>
        </form>

        <div className={styles.register}>
          <p>
            {t("newToDigitalEstate")}{" "}
            <Link href={invited ? "/register?next=/invitations/accept" : "/register"} className={styles.inlineLink}>
              {t("createAccount")}
            </Link>
          </p>
        </div>
      </AccountAccess>
    </>
  );
}
