"use client";

import React, { useState } from "react";
import { DEMO_NOTICE } from "@/lib/demo-notice";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { LockKeyhole, Mail, ShieldPlus, UserRound, Vault } from "lucide-react";
import { AccountAccess } from "@/components/layout/account-access";
import styles from "@/components/layout/account-access.module.css";
import { ResendConfirmation, type Confirmation } from "@/components/resend-confirmation";
import { Button, FieldLabel, Input } from "@/components/ui/primitives";
import { Callout } from "@/components/ui/callout";
import { PasswordInput } from "@/components/ui/password-input";
import { useAccessibility } from "@/components/providers/accessibility-provider";
import { useToast } from "@/components/providers/toast-provider";

export default function RegisterPage() {
  const router = useRouter();
  const invited = useSearchParams().get("next") === "/invitations/accept";
  const signInHref = invited ? "/login?next=/invitations/accept" : "/login";
  const { t, language } = useAccessibility();
  const { toast } = useToast();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [estateName, setEstateName] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [confirmation, setConfirmation] = useState<Confirmation>();
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setLoading(true);
    setError(null);

    const res = await fetch("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        adult: form.has("adult"),
        termsAccepted: form.has("termsAccepted"),
        privacyConsent: form.has("privacyConsent"),
        noticeVersion: DEMO_NOTICE,
        fullName,
        email,
        password,
        estateName: estateName || undefined,
      }),
    }).catch(() => null);
    const data = await res?.json().catch(() => null);
    setLoading(false);

    if (!res || !data) {
      setError("Couldn’t confirm registration. Check your connection and try signing in.");
      return;
    }
    if (!res.ok) {
      setError(data.error || "Registration failed.");
      return;
    }

    if (data.confirmation) {
      setPassword("");
      setEmail(data.user.email);
      setConfirmation(data.confirmation);
      return;
    }

    toast({
      kind: "success",
      title: "Estate vault created",
      description: data.verificationUrlPreview
        ? "Check Notifications for your development email verification link."
        : "Check your inbox to verify your email address.",
    });
    router.push(invited ? "/invitations/accept" : "/dashboard");
    router.refresh();
  };

  if (confirmation) {
    return (
      <AccountAccess mode="register" heading="Verify your email" description="Your account is ready for verification.">
        <div className="mt-6 space-y-5">
          <p className="break-all font-semibold">{email}</p>
          <ResendConfirmation email={email} initial={confirmation} />
          <Link href={signInHref} className="inline-block font-semibold text-accent hover:underline">Sign in</Link>
        </div>
      </AccountAccess>
    );
  }

  return (
    <AccountAccess mode="register" heading={t("createYourVault")}
      description={invited ? "Use the email address that received the invitation. Verify it to see your invitations." : t("createEstateDescription")}>
      <form onSubmit={handleSubmit} className={styles.form}>
        <p className={styles.demoNotice}><strong>Private college demo · 18+ only</strong><br />Use fictional records and a test email you control. Never upload real documents or anyone else’s personal data.</p>
        {error && (
          <Callout tone="danger" role="alert">
            {error}
          </Callout>
        )}

        <div>
          <FieldLabel htmlFor="fullName">{t("fullName")}</FieldLabel>
          <div className={styles.credential}>
            <UserRound size={18} aria-hidden />
            <Input
              id="fullName"
              autoComplete="name"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Your full name"
            />
          </div>
        </div>

        <div>
          <FieldLabel htmlFor="email">{t("emailAddress")}</FieldLabel>
          <div className={styles.credential}>
            <Mail size={18} aria-hidden />
            <Input
              id="email"
              autoComplete="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
            />
          </div>
        </div>

        <div>
          <FieldLabel htmlFor="estateName">{language === "en" ? "Estate vault name (optional)" : t("estateName")}</FieldLabel>
          <div className={styles.credential}>
            <Vault size={18} aria-hidden />
            <Input
              id="estateName"
              value={estateName}
              onChange={(e) => setEstateName(e.target.value)}
              placeholder="Family archive"
            />
          </div>
        </div>

        <div>
          <FieldLabel htmlFor="password">{t("password")}</FieldLabel>
          <div className={styles.credential}>
            <LockKeyhole size={18} aria-hidden />
            <PasswordInput
              id="password"
              autoComplete="new-password"
              aria-describedby="password-help"
              minLength={10}
              showStrength
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <p id="password-help" className={styles.hint}>{language === "en" ? "Use at least 10 characters with uppercase and lowercase letters and a number." : t("passwordRequirements")}</p>
        </div>

        <fieldset className={styles.declarations}>
          <legend className="sr-only">Eligibility and permissions</legend>
          <label><input name="adult" type="checkbox" required /><span>I confirm I am 18 or older and can enter an agreement in India.</span></label>
          <label><input name="termsAccepted" type="checkbox" required /><span>I accept the <Link href="/terms" target="_blank" rel="noopener">demo terms</Link>.</span></label>
          <label><input name="privacyConsent" type="checkbox" required /><span>I consent to the use of my account details and activity to run and secure the demo as described in the <Link href="/privacy" target="_blank" rel="noopener">privacy notice</Link>. I can <Link href="/contact" target="_blank" rel="noopener">withdraw consent</Link>.</span></label>
        </fieldset>
        <Button type="submit" className={styles.submit} loading={loading}>
          {!loading && <ShieldPlus size={18} aria-hidden />}
          {loading ? "Creating your vault…" : language === "en" ? "Create Estate Account" : t("createEstateAccount")}
        </Button>
      </form>

      <p className={styles.register}>
        {t("alreadyRegistered")}{" "}
        <Link href={signInHref} className={styles.inlineLink}>
          {t("signIn")}
        </Link>
      </p>
    </AccountAccess>
  );
}
