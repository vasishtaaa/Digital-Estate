"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShieldPlus } from "lucide-react";
import { DigitalEstateLogo } from "@/components/brand/logo";
import { Button, Card, FieldLabel, Input } from "@/components/ui/primitives";
import { useToast } from "@/components/providers/toast-provider";

export default function RegisterPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [estateName, setEstateName] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          email,
          password,
          estateName: estateName || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setError(data.error || "Registration failed.");
        return;
      }

      toast({
        kind: "success",
        title: "Estate vault created",
        description: data.verificationUrlPreview
          ? "Check Notifications for your development email verification link."
          : "Check your inbox to verify your email address.",
      });
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Couldn’t reach DigitalEstate. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[var(--bg)] px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <Link href="/" className="inline-flex justify-center">
            <DigitalEstateLogo />
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight pt-2">
            Create your DigitalEstate
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Set up an encrypted legacy vault with periodic safety check-ins.
          </p>
        </div>

        <Card>
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-400">
                {error}
                {error.toLowerCase().includes("already exists") && (
                  <p className="mt-2">
                    <Link href="/login" className="underline">Sign in</Link>
                    {" or "}
                    <Link href="/forgot-password" className="underline">reset your password</Link>.
                  </p>
                )}
              </div>
            )}

            <div>
              <FieldLabel htmlFor="fullName">Full name</FieldLabel>
              <Input
                id="fullName"
                autoComplete="name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Aarav Sharma"
              />
            </div>

            <div>
              <FieldLabel htmlFor="email">Email address</FieldLabel>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="aarav@example.com"
              />
            </div>

            <div>
              <FieldLabel htmlFor="estateName">Estate vault name (optional)</FieldLabel>
              <Input
                id="estateName"
                value={estateName}
                onChange={(e) => setEstateName(e.target.value)}
                placeholder="Sharma Family Digital Estate"
              />
            </div>

            <div>
              <FieldLabel htmlFor="password">
                Password (min 10 chars, uppercase, lowercase, number)
              </FieldLabel>
              <Input
                id="password"
                type="password"
                autoComplete="new-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="StrongPassphrase2026"
              />
            </div>

            <Button type="submit" className="w-full" disabled={loading}>
              <ShieldPlus className="w-4 h-4" />
              {loading ? "Provisioning Encrypted Vault..." : "Create Estate Account"}
            </Button>
          </form>

          <p className="mt-5 pt-4 border-t border-[var(--border)] text-xs text-center text-[var(--text-secondary)]">
            Already registered?{" "}
            <Link href="/login" className="text-emerald-500 font-medium hover:underline">
              Sign in
            </Link>
          </p>
        </Card>
      </div>
    </div>
  );
}
