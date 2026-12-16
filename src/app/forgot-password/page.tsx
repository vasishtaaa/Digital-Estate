"use client";

import React, { useState } from "react";
import Link from "next/link";
import { AuthShell } from "@/components/layout/auth-shell";
import { Button, FieldLabel, Input } from "@/components/ui/primitives";
import { Callout } from "@/components/ui/callout";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPreview(null);
    setLoading(true);
    const res = await fetch("/api/auth/forgot-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const data = await res.json().catch(() => ({}));
    setLoading(false);
    if (process.env.NODE_ENV === "development" && data.resetUrlPreview) {
      const url = new URL(data.resetUrlPreview, window.location.origin);
      if (url.origin === window.location.origin && url.pathname === "/reset-password") setPreview(url.href);
    }
    setMessage(
      data.message ||
        "If an account exists for that email, a password reset link has been issued."
    );
  };

  return (
    <AuthShell heading="Recover account access" description="Enter the email address connected to your vault.">
          <form onSubmit={submit} className="space-y-4">
            <div>
              <FieldLabel htmlFor="email">Registered email address</FieldLabel>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
              />
            </div>
            <Button type="submit" className="w-full" loading={loading}>
              {loading ? "Requesting link…" : "Request Reset Link"}
            </Button>
          </form>
          {preview && <Link href={preview} className="text-accent underline">Preview local reset link</Link>}
          {message && (
            <Callout className="mt-4" tone="success" role="status">{message}</Callout>
          )}
          <div className="mt-4 text-center text-xs">
            <Link href="/login" className="text-accent hover:underline">
              Back to Sign In
            </Link>
          </div>
    </AuthShell>
  );
}
