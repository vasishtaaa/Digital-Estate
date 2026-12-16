"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShieldPlus } from "lucide-react";
import { DigitalEstateLogo } from "@/components/brand/logo";
import { Button, Card, FieldLabel, Input } from "@/components/ui/primitives";
import { useToast } from "@/components/providers/toast-provider";
import { useAccessibility } from "@/components/providers/accessibility-provider";
import { AccessibilityControls } from "@/components/ui/accessibility-controls";

export default function RegisterPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { t } = useAccessibility();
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
        setError(data.error || t("registrationError"));
        return;
      }

      toast({
        kind: "success",
        title: t("estateCreated"),
        description: data.verificationUrlPreview
          ? t("checkDevelopmentNotice")
          : t("checkVerificationNotice"),
      });
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError(t("connectionError"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <main aria-labelledby="register-heading" className="min-h-screen flex flex-col items-center justify-center bg-[var(--bg)] px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <AccessibilityControls className="justify-center" />
        <div className="text-center space-y-2">
          <Link href="/" className="inline-flex justify-center">
            <DigitalEstateLogo />
          </Link>
          <h1 id="register-heading" className="text-2xl font-semibold tracking-tight pt-2">
            {t("createEstate")}
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {t("createEstateDescription")}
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
              <FieldLabel htmlFor="fullName">{t("fullName")}</FieldLabel>
              <Input
                id="fullName"
                autoComplete="name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder={t("fullName")}
              />
            </div>

            <div>
              <FieldLabel htmlFor="email">{t("emailAddress")}</FieldLabel>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t("emailPlaceholder")}
              />
            </div>

            <div>
              <FieldLabel htmlFor="estateName">{t("estateName")}</FieldLabel>
              <Input
                id="estateName"
                value={estateName}
                onChange={(e) => setEstateName(e.target.value)}
                placeholder={t("familyNamePlaceholder")}
              />
            </div>

            <div>
              <FieldLabel htmlFor="password">
                {t("passwordRequirements")}
              </FieldLabel>
              <Input
                id="password"
                type="password"
                autoComplete="new-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t("passwordPlaceholder")}
              />
            </div>

            <Button type="submit" className="w-full" disabled={loading}>
              <ShieldPlus className="w-4 h-4" />
              {loading ? t("creatingEstate") : t("createEstateAccount")}
            </Button>
          </form>

          <p className="mt-5 pt-4 border-t border-[var(--border)] text-xs text-center text-[var(--text-secondary)]">
            {t("alreadyRegistered")}{" "}
            <Link href="/login" className="text-emerald-500 font-medium hover:underline">
              Sign in
            </Link>
          </p>
        </Card>
      </div>
    </main>
  );
}
