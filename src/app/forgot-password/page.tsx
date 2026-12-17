"use client";

import React, { useState } from "react";
import Link from "next/link";
import { TranslatedText } from "@/components/ui/translated-text";
import { AccountAccess } from "@/components/layout/account-access";
import styles from "@/components/layout/account-access.module.css";
import { Button, FieldLabel, Input } from "@/components/ui/primitives";
import { Callout } from "@/components/ui/callout";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setError(null);
    setPreview(null);
    setLoading(true);
    const res = await fetch("/api/auth/forgot-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    }).catch(() => null);
    const data = await res?.json().catch(() => null);
    setLoading(false);
    if (!res || !data) {
      setError("Couldn’t reach DigitalEstate. Check your connection and try again.");
      return;
    }
    if (!res.ok) {
      setError("Couldn’t request a reset link. Please try again later.");
      return;
    }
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
    <AccountAccess mode="login" heading={<TranslatedText name="recoverHeading" />} description="Enter the email address connected to your vault.">
      <form onSubmit={submit} className={styles.form}>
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
        <Button type="submit" className={styles.submit} loading={loading}>
          {loading ? "Requesting link…" : "Request Reset Link"}
        </Button>
      </form>
      {error && <Callout className="mt-4" tone="danger" role="alert">{error}</Callout>}
      {preview && <Link href={preview} className="text-accent underline">Preview local reset link</Link>}
      {message && (
        <Callout className="mt-4" tone="success" role="status">{message}</Callout>
      )}
      <div className={styles.register}>
        <Link href="/login" className={styles.inlineLink}>
          Back to sign in
        </Link>
      </div>
    </AccountAccess>
  );
}
