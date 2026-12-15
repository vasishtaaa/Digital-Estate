"use client";

import React, { useState } from "react";
import Link from "next/link";
import { DigitalEstateLogo } from "@/components/brand/logo";
import { Button, Card, FieldLabel, Input } from "@/components/ui/primitives";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [resetUrlPreview, setResetUrlPreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setResetUrlPreview(null);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json().catch(() => ({}));
      setMessage(
        data.message ||
          "If an account exists for that email, a password reset link has been issued."
      );
      setResetUrlPreview(data.resetUrlPreview || null);
    } catch {
      setMessage("Couldn’t reach DigitalEstate. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--bg)] px-4">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <Link href="/" className="inline-flex justify-center">
            <DigitalEstateLogo />
          </Link>
          <h1 className="text-2xl font-semibold pt-2">Recover account access</h1>
        </div>
        <Card>
          <form onSubmit={submit} className="space-y-4">
            <div>
              <FieldLabel htmlFor="email">Registered email address</FieldLabel>
              <Input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
              />
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Issuing reset token..." : "Request Reset Link"}
            </Button>
          </form>
          {message && (
            <div className="mt-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs space-y-2">
              <p role="status">{message}</p>
              {resetUrlPreview && (
                <Link
                  href={resetUrlPreview}
                  className="font-medium text-emerald-500 hover:underline"
                >
                  Open the local password reset link
                </Link>
              )}
            </div>
          )}
          <div className="mt-4 text-center text-xs">
            <Link href="/login" className="text-emerald-500 hover:underline">
              Back to Sign In
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
}
