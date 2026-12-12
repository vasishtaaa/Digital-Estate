"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShieldPlus } from "lucide-react";
import { AuthShell } from "@/components/layout/auth-shell";
import { Button, FieldLabel, Input } from "@/components/ui/primitives";
import { Callout } from "@/components/ui/callout";
import { PasswordInput } from "@/components/ui/password-input";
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
    setLoading(false);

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
  };

  return (
    <AuthShell heading="Create your DigitalEstate" description="Set up an encrypted vault and choose a safety check-in schedule.">
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <Callout tone="danger" role="alert">
                {error}
              </Callout>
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
                autoComplete="email"
                type="email"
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
              <PasswordInput
                id="password"
                autoComplete="new-password"
                showStrength
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            <Button type="submit" className="w-full" loading={loading}>
              <ShieldPlus className="w-4 h-4" />
              {loading ? "Provisioning Encrypted Vault..." : "Create Estate Account"}
            </Button>
          </form>

          <p className="mt-5 pt-4 border-t border-[var(--border)] text-xs text-center text-[var(--text-secondary)]">
            Already registered?{" "}
            <Link href="/login" className="text-accent font-medium hover:underline">
              Sign in
            </Link>
          </p>
    </AuthShell>
  );
}
