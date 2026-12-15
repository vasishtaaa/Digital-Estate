import crypto from "node:crypto";
import { cookies, headers } from "next/headers";
import { getAppUrl, isDemoModeEnabled, isSupabaseConfigured } from "@/lib/config";
import { localRepo } from "@/lib/db/repository-local";
import { getDbRepo } from "@/lib/db/repository";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/supabase/server";
import {
  decryptText,
  encryptText,
  generateRandomToken,
  hashPassword,
  hashToken,
  signSessionCookie,
  verifyPassword,
  verifySessionCookie,
} from "@/lib/security/crypto";
import { buildTotpUri, generateTotpSecret, verifyTotpCode } from "@/lib/security/totp";
import { recordAuditEvent } from "./audit";
import { dispatchNotification } from "./notifications";
import type { Profile } from "@/types/database";

export const SESSION_COOKIE_NAME = "de_session";
const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;

export async function getRequestClientIp(): Promise<string> {
  try {
    const h = await headers();
    return (
      h.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      h.get("x-real-ip") ||
      "127.0.0.1"
    );
  } catch {
    return "127.0.0.1";
  }
}

export async function getRequestUserAgent(): Promise<string> {
  try {
    const h = await headers();
    return h.get("user-agent") || "unknown";
  } catch {
    return "unknown";
  }
}

export async function setSessionCookie(userId: string, sessionId: string) {
  const exp = Date.now() + SESSION_DURATION_MS;
  const signed = signSessionCookie({ sid: sessionId, uid: userId, exp });
  try {
    const cookieStore = await cookies();
    cookieStore.set(SESSION_COOKIE_NAME, signed, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      expires: new Date(exp),
    });
  } catch {
    // Outside Next.js request scope (e.g., Vitest service integration test)
  }
}

export async function clearSessionCookie() {
  try {
    const cookieStore = await cookies();
    cookieStore.set(SESSION_COOKIE_NAME, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 0,
    });
  } catch {
    // Outside Next.js request scope
  }
}

export async function getCurrentSession(): Promise<{
  user: Profile;
  sessionId: string;
} | null> {
  if (isSupabaseConfigured()) {
    try {
      const supabase = await createSupabaseServerClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user || user.app_metadata.demo_role) return null;
      const profile = await getDbRepo().getProfileById(user.id);
      if (!profile || profile.is_demo_account || profile.account_status !== "active") return null;
      return { user: profile, sessionId: `supa:${user.id}` };
    } catch {
      return null;
    }
  }

  try {
    const cookieStore = await cookies();
    const rawCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!rawCookie) return null;
    const payload = verifySessionCookie(rawCookie);
    if (!payload) return null;

    const session = await localRepo.getLocalSessionById(payload.sid);
    if (!session || session.revoked_at || session.user_id !== payload.uid) {
      return null;
    }
    if (new Date(session.expires_at).getTime() <= Date.now()) {
      return null;
    }

    const profile = await localRepo.getProfileById(payload.uid);
    if (!profile || (profile.is_demo_account && !isDemoModeEnabled()) || profile.account_status !== "active") {
      return null;
    }
    return { user: profile, sessionId: session.id };
  } catch {
    return null;
  }
}

export async function registerUser(input: {
  fullName: string;
  email: string;
  password: string;
  estateName?: string;
}): Promise<{
  profile: Profile;
  verificationUrlPreview?: string;
}> {
  const email = input.email.toLowerCase();
  const repo = getDbRepo();
  const existing = await repo.getProfileByEmail(email);
  if (existing) {
    throw new Error("An account with this email address already exists.");
  }

  let userId: string = crypto.randomUUID();
  let verifyUrlPreview: string | undefined;

  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password: input.password,
      email_confirm: false,
      user_metadata: { full_name: input.fullName },
    });
    if (error || !data.user) {
      throw new Error(error?.message ?? "Supabase registration failed.");
    }
    userId = data.user.id;
  }

  const profile = await repo.createProfile({
    id: userId,
    email,
    full_name: input.fullName,
    preferred_name: input.fullName.split(" ")[0],
    email_verified: false,
  });

  if (!isSupabaseConfigured()) {
    const { hash, salt } = hashPassword(input.password);
    const rawVerifyToken = generateRandomToken(24);
    await localRepo.createLocalCredentials({
      userId,
      passwordHash: hash,
      passwordSalt: salt,
      emailVerificationTokenHash: hashToken(rawVerifyToken),
    });
    verifyUrlPreview = `/api/auth/verify-email?token=${encodeURIComponent(rawVerifyToken)}`;

    await dispatchNotification({
      userId,
      userEmail: email,
      type: "suspicious_activity",
      title: "Verify your DigitalEstate email",
      message: `Confirm your email address using the verification link.`,
      actionUrl: verifyUrlPreview,
      emailSubject: "Verify your DigitalEstate account",
      emailBody: `Open ${verifyUrlPreview} to verify your email address.`,
    });
  }

  const estate = await repo.createEstate({
    owner_id: userId,
    name: input.estateName || `${input.fullName.split(" ")[0]}'s Digital Estate`,
    description: "Primary personal and family legacy vault.",
  });

  const nextCheckin = new Date(Date.now() + 30 * 86400 * 1000).toISOString();
  await repo.upsertCheckinSettings({
    estate_id: estate.id,
    owner_id: userId,
    interval_days: 30,
    interval_preset: "30",
    grace_period_days: 7,
    required_verifier_approvals: 2,
    waiting_period_hours: 48,
    next_checkin_due_at: nextCheckin,
    last_checkin_at: new Date().toISOString(),
    grace_expires_at: null,
    reminder_sent_count: 0,
    status: "active",
  });

  await recordAuditEvent({
    estateId: estate.id,
    actorId: userId,
    actorEmail: email,
    actorRole: "owner",
    action: "auth.register",
    resourceType: "profile",
    resourceId: userId,
    status: "success",
    ipAddress: await getRequestClientIp(),
  });

  if (isSupabaseConfigured()) {
    // Admin-created users are not sent a confirmation email automatically.
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.resend({
      type: "signup",
      email,
      options: { emailRedirectTo: new URL("/login", getAppUrl()).href },
    });
    if (error) console.warn("Signup confirmation email request failed", { code: error.code, status: error.status });
  }

  return { profile, verificationUrlPreview: verifyUrlPreview };
}

export async function loginWithPassword(input: {
  email: string;
  password: string;
  totpCode?: string;
}, portal?: "admin" | "user"): Promise<
  | { status: "authenticated"; user: Profile; sessionId: string }
  | { status: "hosted_demo" }
  | { status: "mfa_required" }
> {
  const email = input.email.toLowerCase();
  const ip = await getRequestClientIp();
  const ua = await getRequestUserAgent();

  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password: input.password,
    });
    if (error || !data.user) {
      await recordAuditEvent({
        actorEmail: email,
        actorRole: "anonymous",
        action: "auth.login_failed",
        resourceType: "session",
        resourceId: email,
        status: "denied",
        ipAddress: ip,
      });
      throw new Error("Invalid email or password.");
    }
    if (["owner", "reviewer"].includes(data.user.app_metadata.demo_role)) {
      if (portal === "admin") {
        await supabase.auth.signOut({ scope: "local" });
        throw new Error("Invalid administrator credentials.");
      }
      return { status: "hosted_demo" };
    }
    const profile = await getDbRepo().getProfileById(data.user.id);
    if (!profile || profile.is_demo_account || profile.account_status !== "active") {
      await supabase.auth.signOut();
      throw new Error("Account is suspended or locked.");
    }
    if (portal && profile.platform_role !== portal) {
      await supabase.auth.signOut({ scope: "local" });
      throw new Error("Invalid credentials for this sign-in portal.");
    }
    if (data.user.email_confirmed_at && !profile.email_verified) {
      await getDbRepo().updateProfile(profile.id, { email_verified: true });
      profile.email_verified = true;
    }
    await recordAuditEvent({
      actorId: profile.id,
      actorEmail: profile.email,
      actorRole: profile.platform_role,
      action: "auth.login",
      resourceType: "session",
      resourceId: profile.id,
      status: "success",
      ipAddress: ip,
    });
    return { status: "authenticated", user: profile, sessionId: `supa:${profile.id}` };
  }

  const profile = await localRepo.getProfileByEmail(email);
  if (!profile) {
    await recordAuditEvent({
      actorEmail: email,
      actorRole: "anonymous",
      action: "auth.login_failed",
      resourceType: "session",
      resourceId: email,
      status: "denied",
      metadata: { reason: "unknown_email" },
      ipAddress: ip,
    });
    throw new Error("Invalid email or password.");
  }

  if (profile.is_demo_account && !isDemoModeEnabled()) throw new Error("Invalid email or password.");
  if (profile.account_status === "suspended") {
    throw new Error("This account has been suspended by a system administrator.");
  }
  if (
    profile.locked_until &&
    new Date(profile.locked_until).getTime() > Date.now()
  ) {
    throw new Error("Account temporarily locked due to repeated failed attempts.");
  }

  const creds = await localRepo.getLocalCredentials(profile.id);
  if (!creds || !verifyPassword(input.password, creds.password_hash, creds.password_salt)) {
    const attempts = profile.failed_login_attempts + 1;
    const lockedUntil =
      attempts >= MAX_FAILED_ATTEMPTS
        ? new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000).toISOString()
        : null;
    await localRepo.updateProfile(profile.id, {
      failed_login_attempts: attempts,
      locked_until: lockedUntil,
    });
    if (attempts >= MAX_FAILED_ATTEMPTS) {
      await dispatchNotification({
        userId: profile.id,
        userEmail: profile.email,
        type: "suspicious_activity",
        title: "Repeated failed sign-in attempts",
        message: `Your account was temporarily locked for ${LOCKOUT_MINUTES} minutes after ${attempts} failed login attempts.`,
      });
    }
    await recordAuditEvent({
      actorId: profile.id,
      actorEmail: profile.email,
      actorRole: profile.platform_role,
      action: "auth.login_failed",
      resourceType: "session",
      resourceId: profile.id,
      status: "denied",
      metadata: { failedAttempts: attempts },
      ipAddress: ip,
    });
    throw new Error("Invalid email or password.");
  }

  if (portal && profile.platform_role !== portal) {
    throw new Error("Invalid credentials for this sign-in portal.");
  }

  if (profile.mfa_enabled && profile.mfa_secret_encrypted) {
    if (!input.totpCode) {
      return { status: "mfa_required" };
    }
    const mfaParts = profile.mfa_secret_encrypted.split(".");
    const secret = decryptText(
      mfaParts[0],
      mfaParts[1],
      mfaParts[2],
      `mfa:${profile.id}`,
      mfaParts[3]
    );
    if (!verifyTotpCode(secret, input.totpCode)) {
      await recordAuditEvent({
        actorId: profile.id,
        actorEmail: profile.email,
        actorRole: profile.platform_role,
        action: "auth.mfa_failed",
        resourceType: "session",
        resourceId: profile.id,
        status: "denied",
        ipAddress: ip,
      });
      throw new Error("Invalid 6-digit authentication code.");
    }
  }

  await localRepo.updateProfile(profile.id, {
    failed_login_attempts: 0,
    locked_until: null,
  });

  const sessionId = crypto.randomUUID();
  const rawToken = generateRandomToken(24);
  await localRepo.createLocalSession({
    id: sessionId,
    userId: profile.id,
    tokenHash: hashToken(rawToken),
    userAgent: ua,
    ipAddress: ip,
    mfaVerified: true,
    expiresAt: new Date(Date.now() + SESSION_DURATION_MS).toISOString(),
  });
  await setSessionCookie(profile.id, sessionId);

  await recordAuditEvent({
    actorId: profile.id,
    actorEmail: profile.email,
    actorRole: profile.platform_role,
    action: "auth.login",
    resourceType: "session",
    resourceId: sessionId,
    status: "success",
    ipAddress: ip,
  });

  return { status: "authenticated", user: profile, sessionId };
}

export async function createDirectSessionForUser(user: Profile): Promise<string> {
  const sessionId = crypto.randomUUID();
  await localRepo.createLocalSession({
    id: sessionId,
    userId: user.id,
    tokenHash: hashToken(generateRandomToken(24)),
    userAgent: await getRequestUserAgent(),
    ipAddress: await getRequestClientIp(),
    mfaVerified: true,
    expiresAt: new Date(Date.now() + SESSION_DURATION_MS).toISOString(),
  });
  await setSessionCookie(user.id, sessionId);
  return sessionId;
}

export async function verifyEmailToken(rawToken: string): Promise<boolean> {
  const hashed = hashToken(rawToken);
  const creds = await localRepo.findCredentialsByVerifyTokenHash(hashed);
  if (!creds) return false;
  await localRepo.updateProfile(creds.user_id, { email_verified: true });
  await localRepo.updateLocalCredentials(creds.user_id, {
    email_verification_token_hash: null,
  });
  return true;
}

export async function requestPasswordReset(
  email: string
): Promise<{ resetUrlPreview?: string }> {
  const cleanEmail = email.toLowerCase();
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: new URL("/reset-password", getAppUrl()).href,
    });
    // Preserve a uniform public response to avoid revealing registered addresses.
    // Log only the provider error code/status, never email addresses or reset links.
    if (error) console.warn("Password recovery email request failed", { code: error.code, status: error.status });
    return {};
  }

  const profile = await localRepo.getProfileByEmail(cleanEmail);
  if (!profile) {
    return {};
  }
  const credentials = await localRepo.getLocalCredentials(profile.id);
  if (!credentials) return {};

  const rawToken = generateRandomToken(24);
  const expiresAt = new Date(Date.now() + 3600 * 1000).toISOString();
  await localRepo.updateLocalCredentials(profile.id, {
    reset_token_hash: hashToken(rawToken),
    reset_token_expires_at: expiresAt,
  });
  const resetLinkPreview = `/reset-password?token=${encodeURIComponent(rawToken)}`;
  await dispatchNotification({
    userId: profile.id,
    userEmail: profile.email,
    type: "suspicious_activity",
    title: "Password reset requested",
    message: `A password reset link was issued (expires in 60 minutes).`,
    emailSubject: "DigitalEstate Password Reset",
    emailBody: `Use ${new URL(resetLinkPreview, getAppUrl()).href} to reset your password.`,
  });

  if (
    process.env.NODE_ENV === "development" &&
    process.env.ENABLE_LOCAL_EMAIL_PREVIEWS === "true"
  ) {
    return { resetUrlPreview: new URL(resetLinkPreview, getAppUrl()).href };
  }
  return {};
}

export async function completePasswordReset(
  rawToken: string,
  newPassword: string
): Promise<boolean> {
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    // Direct recovery token hashes work even when the email is opened on a
    // different device. Legacy PKCE links still work in the requesting browser.
    const { error } = rawToken.startsWith("recovery:")
      ? await supabase.auth.verifyOtp({ token_hash: rawToken.slice("recovery:".length), type: "recovery" })
      : await supabase.auth.exchangeCodeForSession(rawToken);
    if (error) return false;
    try {
      const updated = await supabase.auth.updateUser({ password: newPassword });
      return !updated.error;
    } finally {
      await supabase.auth.signOut();
    }
  }
  const hashed = hashToken(rawToken);
  const creds = await localRepo.findCredentialsByResetTokenHash(hashed);
  if (!creds || !creds.reset_token_expires_at) return false;
  if (new Date(creds.reset_token_expires_at).getTime() <= Date.now()) {
    return false;
  }
  const { hash, salt } = hashPassword(newPassword);
  await localRepo.updateLocalCredentials(creds.user_id, {
    password_hash: hash,
    password_salt: salt,
    reset_token_hash: null,
    reset_token_expires_at: null,
  });
  await localRepo.revokeAllLocalSessionsForUser(creds.user_id);
  return true;
}

export async function beginTotpEnrollment(user: Profile): Promise<{
  secret: string;
  otpauthUri: string;
}> {
  const secret = generateTotpSecret();
  const encrypted = encryptText(secret, `mfa:${user.id}`);
  const packed = `${encrypted.ciphertextBase64}.${encrypted.iv}.${encrypted.authTag}.${encrypted.keyId}`;
  await getDbRepo().updateProfile(user.id, {
    mfa_secret_encrypted: packed,
    mfa_enabled: false,
  });
  return {
    secret,
    otpauthUri: buildTotpUri(user.email, secret),
  };
}

export async function confirmTotpEnrollment(
  user: Profile,
  code: string
): Promise<boolean> {
  const fresh = await getDbRepo().getProfileById(user.id);
  if (!fresh?.mfa_secret_encrypted) return false;
  const parts = fresh.mfa_secret_encrypted.split(".");
  if (parts.length < 3) return false;
  const secret = decryptText(parts[0], parts[1], parts[2], `mfa:${user.id}`, parts[3]);
  if (!verifyTotpCode(secret, code)) return false;
  await getDbRepo().updateProfile(user.id, { mfa_enabled: true });
  await recordAuditEvent({
    actorId: user.id,
    actorEmail: user.email,
    actorRole: user.platform_role,
    action: "auth.mfa_enabled",
    resourceType: "profile",
    resourceId: user.id,
    status: "success",
  });
  return true;
}

export async function logoutCurrentSession(): Promise<void> {
  const current = await getCurrentSession();
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  } else if (current) {
    await localRepo.revokeLocalSession(current.sessionId);
  }
  await clearSessionCookie();
  if (current) {
    await recordAuditEvent({
      actorId: current.user.id,
      actorEmail: current.user.email,
      actorRole: current.user.platform_role,
      action: "auth.logout",
      resourceType: "session",
      resourceId: current.sessionId,
      status: "success",
    });
  }
}
