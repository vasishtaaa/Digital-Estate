"use client";

import { RouteLoader } from "@/components/layout/workspace-loader";
import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { TranslatedText } from "@/components/ui/translated-text";
import { AccountAccess } from "@/components/layout/account-access";
import styles from "@/components/layout/account-access.module.css";
import { Button, FieldLabel, Input } from "@/components/ui/primitives";
import { Callout } from "@/components/ui/callout";
import { PasswordInput } from "@/components/ui/password-input";
import { useToast } from "@/components/providers/toast-provider";

function ResetPasswordForm() {
  const params = useSearchParams();
  const router = useRouter();
  const { toast } = useToast();
  const hash = params.get("token_hash");
  const linkToken = hash && params.get("type") === "recovery" ? "recovery:" + hash : params.get("code") || params.get("token") || "";
  const [manualToken, setManualToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const res = await fetch("/api/auth/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: linkToken || manualToken, newPassword }),
    }).catch(() => null);
    const data = await res?.json().catch(() => null);
    setLoading(false);
    if (!res || !data) {
      setError("Couldn’t reach DigitalEstate. Check your connection and try again.");
      return;
    }
    if (!res.ok) {
      setError(data.error || "Password reset failed.");
      return;
    }
    toast({ kind: "success", title: "Password updated. Sign in with your new password." });
    router.replace("/login");
  };

  return (
    <form onSubmit={submit} className={styles.form}>
      {error && (
        <Callout tone="danger" role="alert">
          {error}
        </Callout>
      )}
      {!linkToken && <div>
        <FieldLabel htmlFor="token">Reset token</FieldLabel>
        <Input
          id="token"
          type="password"
          autoComplete="off"
          required
          value={manualToken}
          onChange={(e) => setManualToken(e.target.value)}
        />
      </div>}
      <div>
        <FieldLabel htmlFor="newPassword">New password</FieldLabel>
        <PasswordInput
          id="newPassword"
          autoComplete="new-password"
          showStrength
          required
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
        />
      </div>
      <Button type="submit" className={styles.submit} loading={loading}>
        {loading ? "Updating..." : "Reset Password"}
      </Button>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <AccountAccess mode="login" heading={<TranslatedText name="resetHeading" />} description="Choose a new password for your vault.">
      <Suspense fallback={<RouteLoader />}>
        <ResetPasswordForm />
      </Suspense>
      <div className={styles.register}>
        <Link href="/forgot-password" className={styles.inlineLink}>Request another reset link</Link>
      </div>
    </AccountAccess>
  );
}
