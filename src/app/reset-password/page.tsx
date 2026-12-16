"use client";

import React, { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AuthShell } from "@/components/layout/auth-shell";
import { Button, FieldLabel, Input, Skeleton } from "@/components/ui/primitives";
import { Callout } from "@/components/ui/callout";
import { PasswordInput } from "@/components/ui/password-input";
import { useToast } from "@/components/providers/toast-provider";

function ResetPasswordForm() {
  const params = useSearchParams();
  const router = useRouter();
  const { toast } = useToast();
  const hash = params.get("token_hash");
  const linkToken = hash && params.get("type") === "recovery" ? "recovery:" + hash : params.get("code") || params.get("token") || "";
  const [token, setToken] = useState(linkToken);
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
      body: JSON.stringify({ token, newPassword }),
    });
    const data = await res.json().catch(() => ({}));
    setLoading(false);
    if (!res.ok) {
      setError(data.error || "Password reset failed.");
      return;
    }
    toast({ kind: "success", title: "Password updated. Sign in with your new password." });
    router.push("/login");
  };

  return (
      <form onSubmit={submit} className="space-y-4">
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
            value={token}
            onChange={(e) => setToken(e.target.value)}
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
        <Button type="submit" className="w-full" loading={loading}>
          {loading ? "Updating..." : "Reset Password"}
        </Button>
      </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <AuthShell heading="Set a new password" description="Choose a new password for your vault.">
        <Suspense fallback={<Skeleton className="h-40" />}>
          <ResetPasswordForm />
        </Suspense>
    </AuthShell>
  );
}
