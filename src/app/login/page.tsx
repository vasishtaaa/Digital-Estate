"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { WorkspaceLoader } from "@/components/layout/workspace-loader";
import { Lock } from "lucide-react";
import { DigitalEstateLogo } from "@/components/brand/logo";
import { Button, Card, FieldLabel, Input } from "@/components/ui/primitives";
import { useToast } from "@/components/providers/toast-provider";
import { useAccessibility } from "@/components/providers/accessibility-provider";
import { AccessibilityControls } from "@/components/ui/accessibility-controls";

export default function LoginPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { t } = useAccessibility();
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
      setError(t("connectionError"));
      return;
    }
    const data = await res.json().catch(() => ({}));
    setLoading(false);

    if (!res.ok) {
      setError(data.error || t("signInError"));
      return;
    }

    if (data.mfaRequired) {
      setMfaStep(true);
      toast({
        kind: "info",
        title: t("twoFactorRequired"),
        description: t("enterAuthenticatorCode"),
      });
      return;
    }

    const destination = data.hostedDemo ? "/demo-estate" : "/dashboard";
    startTransition(() => {
      router.push(destination);
      router.refresh();
    });
  };

  return (
    <main aria-labelledby="login-heading" className="min-h-screen flex flex-col items-center justify-center bg-[var(--bg)] px-4 py-12">
      {(loading || opening) && (
        <div role="status" aria-live="polite" className="fixed inset-0 z-40 grid place-items-center bg-[var(--bg)]">
          <WorkspaceLoader label={opening ? t("signInSuccess") : mfaStep ? t("verifyingCode") : t("signingIn")} />
        </div>
      )}
      <div inert={loading || opening} className="w-full max-w-md space-y-6">
        <AccessibilityControls className="justify-center" />
        <div className="text-center space-y-2">
          <Link href="/" className="inline-flex justify-center">
            <DigitalEstateLogo />
          </Link>
          <h1 id="login-heading" className="text-2xl font-semibold tracking-tight pt-2">
            {t("signInHeading")}
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {t("signInDescription")}
          </p>
        </div>

        <Card>
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-400">
                {error}
              </div>
            )}

            <div>
              <FieldLabel htmlFor="email">{t("emailAddress")}</FieldLabel>
              <Input
                id="email"
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t("emailPlaceholder")}
                disabled={mfaStep}
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="password" className="text-xs font-medium text-[var(--text-secondary)]">
                  {t("password")}
                </label>
                <Link
                  href="/forgot-password"
                  className="text-xs text-emerald-500 hover:underline"
                >
                  {t("forgotPassword")}
                </Link>
              </div>
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                disabled={mfaStep}
              />
            </div>

            {mfaStep && (
              <div>
                <FieldLabel htmlFor="totpCode">{t("enterAuthenticatorCode")}</FieldLabel>
                <Input
                  id="totpCode"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  placeholder="123456"
                />
              </div>
            )}

            <Button type="submit" className="w-full" disabled={loading}>
              <Lock className="w-4 h-4" />
              {loading ? t("signingIn") : t("signInSubmit")}
            </Button>
          </form>

          <div className="mt-5 pt-4 border-t border-[var(--border)] flex flex-col gap-2 text-xs text-center">
            <p className="text-[var(--text-secondary)]">
              {t("newToDigitalEstate")}{" "}
              <Link href="/register" className="text-emerald-500 font-medium hover:underline">
                {t("createAccount")}
              </Link>
            </p>
            <Link href="/admin-login" className="text-[var(--text-secondary)] hover:underline">{t("systemAdmin")} · {t("signIn")}</Link>
          </div>
        </Card>
      </div>
    </main>
  );
}
