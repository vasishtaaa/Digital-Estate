"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { DigitalEstateLogo } from "@/components/brand/logo";
import { Button, Card, FieldLabel, Input } from "@/components/ui/primitives";
import { useToast } from "@/components/providers/toast-provider";
import { AccessibilityControls } from "@/components/ui/accessibility-controls";

function ResetPasswordForm() {
  const params = useSearchParams();
  const router = useRouter();
  const { toast } = useToast();
  const recoveryHash = params.get("token_hash");
  const linkToken = recoveryHash && params.get("type") === "recovery"
    ? `recovery:${recoveryHash}`
    : params.get("code") || params.get("token") || "";
  const [token, setToken] = useState(linkToken);
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Password reset failed.");
        return;
      }
      toast({ kind: "success", title: "Password updated. Sign in with your new password." });
      router.push("/login");
    } catch {
      setError("Could not reach DigitalEstate. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card>
      <form onSubmit={submit} className="space-y-4">
        {error && (
          <div role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-400">
            {error}
          </div>
        )}
        {!linkToken && <div>
          <FieldLabel htmlFor="token">Reset token</FieldLabel>
          <Input
            id="token"
            autoComplete="one-time-code"
            required
            value={token}
            onChange={(e) => setToken(e.target.value)}
          />
        </div>}
        <div>
          <FieldLabel htmlFor="newPassword">New password</FieldLabel>
          <Input
            id="newPassword"
            type="password"
            autoComplete="new-password"
            required
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="StrongNewPass2026"
          />
        </div>
        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? "Updating..." : "Reset Password"}
        </Button>
      </form>
    </Card>
  );
}

export default function ResetPasswordPage() {
  return (
    <main aria-labelledby="reset-password-heading" className="min-h-screen flex items-center justify-center bg-[var(--bg)] px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <AccessibilityControls className="justify-center" />
        <div className="text-center space-y-2">
          <Link href="/" className="inline-flex justify-center">
            <DigitalEstateLogo />
          </Link>
          <h1 id="reset-password-heading" className="text-2xl font-semibold pt-2">
            Set a new password
          </h1>
        </div>
        <Suspense fallback={<Card role="status">Loading...</Card>}>
          <ResetPasswordForm />
        </Suspense>
      </div>
    </main>
  );
}
