import { AppError, Conflict, RateLimited, Unauthorized } from "@/lib/errors";
import { isEmailDeliveryConfigured } from "@/lib/email-config";
import crypto from "node:crypto";
import { cookies, headers } from "next/headers";
import { getAppUrl, isDemoModeEnabled, isSupabaseConfigured } from "@/lib/config";
import { localRepo } from "@/lib/db/repository-local";
import { getDbRepo } from "@/lib/db/repository";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/supabase/server";
import {
  packMfaSecret,
  unpackMfaSecret,
  generateRandomToken,
  hashPassword,
  hashToken,
  signSessionCookie,
  verifyPassword,
  verifySessionCookie,
} from "@/lib/security/crypto";
import { getClientIp } from "@/lib/api/client-ip";
import { limitKey, rateLimiter } from "@/lib/security/rate-limit";
import { buildTotpUri, generateTotpSecret, verifyTotpStep } from "@/lib/security/totp";
import { recordAuditEvent } from "./audit";
import { safeDispatch } from "./notifications";
import type { Profile } from "@/types/database";

export const SESSION_COOKIE_NAME = "de_session";
const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000;

export async function getRequestClientIp(): Promise<string> {
  try {
    return getClientIp(await headers());
  } catch {
    return "unknown";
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

export async function setSessionCookie(userId: string, sessionId: string, tok?: string) {
  const exp = Date.now() + SESSION_DURATION_MS;
  const signed = signSessionCookie({ sid: sessionId, uid: userId, exp, tok });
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

// Supabase password sessions alone do not prove completion of our second factor.
async function proofId(client: Awaited<ReturnType<typeof createSupabaseServerClient>>, packed: string) {
  const { data, error } = await client.auth.getClaims();
  const session = data?.claims.session_id;
  if (error || typeof session !== "string" || !session) throw new Unauthorized("Invalid session");
  return hashToken(session + ":" + packed);
}

async function checkFactor(profile: Profile, code: string, action: "enable" | "login" | "disable") {
  const repo = getDbRepo();
  if (!(await rateLimiter().check(limitKey(action === "enable" ? "enroll" : "mfa", profile.id), 5, 300000)).allowed) return false;
  const packed = action === "enable" ? profile.mfa_pending_secret_encrypted : profile.mfa_secret_encrypted;
  if (!packed || profile.mfa_enabled !== (action !== "enable")) return false;
  const secret = unpackMfaSecret(packed, profile.id);
  const step = verifyTotpStep(secret, code, Date.now(), profile.mfa_last_used_step);
  if (step !== null && await repo.consumeMfaStep(profile.id, packed, step, action)) return true;
  const attempts = profile.failed_login_attempts + 1;
  await repo.updateProfile(profile.id, {
    failed_login_attempts: attempts,
    locked_until: null,
  });
  await recordAuditEvent({ actorId: profile.id, action: "auth.mfa_failed",
    resourceType: "profile", resourceId: profile.id, status: "denied" });
  return false;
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
      if (profile.mfa_enabled) {
        const proof = verifySessionCookie((await cookies()).get(SESSION_COOKIE_NAME)?.value ?? "");
        if (!profile.mfa_secret_encrypted || proof?.uid !== user.id ||
            proof.sid !== await proofId(supabase, profile.mfa_secret_encrypted)) return null;
      }
      const verified = Boolean(user.email_confirmed_at && user.email?.toLowerCase() === profile.email.toLowerCase());
      if (profile.email_verified !== verified) {
        const synced = await getDbRepo().updateProfile(user.id, { email_verified: verified });
        if (!synced || synced.email_verified !== verified) return null;
        return { user: synced, sessionId: `supa:${user.id}` };
      }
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
    if (typeof payload.tok !== "string" || !/^[0-9a-f]{64}$/.test(session.token_hash) ||
        !crypto.timingSafeEqual(Buffer.from(hashToken(payload.tok), "hex"), Buffer.from(session.token_hash, "hex"))) {
      return null;
    }

    const profile = await localRepo.getProfileById(payload.uid);
    if (!profile || (profile.is_demo_account && !isDemoModeEnabled()) || profile.account_status !== "active") {
      return null;
    }
    if ((profile.mfa_enabled && !session.mfa_verified) || !localRepo.touchActiveSession(session.id)) return null;
    return { user: profile, sessionId: session.id };
  } catch {
    return null;
  }
}

// Admin provisioning doesn't send mail. Request it only once the estate exists.
export async function requestSignupConfirmation(email: string) {
  try {
    const client = await createSupabaseServerClient();
    const { error } = await client.auth.resend({
      type: "signup", email, options: { emailRedirectTo: new URL("/login", getAppUrl()).href },
    });
    if (!error) return "requested" as const;
    if (error.status === 429) return "limited" as const;
    console.error("Signup confirmation unavailable", { code: error.code, status: error.status });
  } catch {
    console.error("Signup confirmation request failed");
  }
  return "unavailable" as const;
}

export async function registerUser(input: {
  noticeVersion?: string;
  adult?: boolean;
  termsAccepted?: boolean;
  privacyConsent?: boolean;
  fullName: string;
  email: string;
  password: string;
  estateName?: string;
}): Promise<{
  profile: Profile;
  confirmation?: Awaited<ReturnType<typeof requestSignupConfirmation>>;
  verificationUrlPreview?: string;
}> {
  const declarations = input.noticeVersion && input.adult && input.termsAccepted && input.privacyConsent
    ? { noticeVersion: input.noticeVersion, adultDeclared: true, termsAccepted: true, privacyConsent: true }
    : undefined;
  const email = input.email.toLowerCase();
  const repo = getDbRepo();
  if (process.env.NODE_ENV === "production" && !isSupabaseConfigured() &&
      !isEmailDeliveryConfigured()) {
    throw new Error("Email verification is unavailable. Registration is temporarily disabled.");
  }
  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin.auth.admin.createUser({
      email, password: input.password, email_confirm: false, user_metadata: { full_name: input.fullName },
    });
    if (error?.code === "email_exists" || error?.code === "user_already_exists") {
      throw new Conflict("An account with this email address already exists.");
    }
    if (error || !data.user) throw new Error("Hosted registration failed.");
    const id = data.user.id;
    const provisioned = await admin.rpc("provision_registration", {
      p_user: id, p_email: email, p_name: input.fullName, p_estate: input.estateName || `${input.fullName.split(" ")[0]}'s Digital Estate`,
    });
    if (provisioned.error) {
      // A database rejection confirms rollback. Transport errors have an unknown commit outcome.
      if (!/^[A-Z0-9]{5}$/.test(provisioned.error.code ?? "") && !provisioned.error.code?.startsWith("PGRST")) {
        const saved = await repo.getProfileById(id);
        if (saved) {
          await recordAuditEvent({ actorId: id, actorEmail: email, actorRole: "owner", metadata: declarations,
            action: "auth.register", resourceType: "profile", resourceId: id, status: "success", ipAddress: await getRequestClientIp() });
          return { profile: saved, confirmation: await requestSignupConfirmation(email) };
        }
        console.error("Hosted registration needs reconciliation", { userId: id });
        throw new Error("Hosted registration could not be confirmed.");
      }
      const cleanup = await admin.auth.admin.deleteUser(id);
      if (cleanup.error) console.error("Hosted registration cleanup failed", { userId: id });
      if (provisioned.error.code === "23505") throw new Conflict("An account with this email address already exists.");
      throw new Error("Hosted registration failed.");
    }
    const profile = await repo.getProfileById(id);
    if (!profile) throw new Error("Registered profile unavailable.");
    await recordAuditEvent({ actorId: id, actorEmail: email, actorRole: "owner", estateId: provisioned.data,
      action: "auth.register", metadata: declarations, resourceType: "profile", resourceId: id, status: "success", ipAddress: await getRequestClientIp() });
    return { profile, confirmation: await requestSignupConfirmation(email) };
  }

  if (await repo.getProfileByEmail(email)) throw new Conflict("An account with this email address already exists.");
  const userId = crypto.randomUUID();
  const profile = await repo.createProfile({
    id: userId,
    email,
    full_name: input.fullName,
    preferred_name: input.fullName.split(" ")[0],
    email_verified: false,
  });

  const { hash, salt } = await hashPassword(input.password);
  const rawVerifyToken = generateRandomToken(24);
  await localRepo.createLocalCredentials({
    userId,
    passwordHash: hash,
    passwordSalt: salt,
    emailVerificationTokenHash: hashToken(rawVerifyToken),
  });
  const verifyUrlPreview = `/api/auth/verify-email?token=${encodeURIComponent(rawVerifyToken)}`;

  await safeDispatch({
    userId,
    userEmail: email,
    type: "email_verification",
    title: "Verify your DigitalEstate email",
    message: `Confirm your email address using the verification link.`,
    sensitive: true,
    emailSubject: "Verify your DigitalEstate account",
    emailBody: `Open ${new URL(verifyUrlPreview, getAppUrl()).href} to verify your email address.`,
  });

  const estate = await repo.createEstate({
    is_primary: true,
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
    metadata: declarations,
    resourceType: "profile",
    resourceId: userId,
    status: "success",
    ipAddress: await getRequestClientIp(),
  });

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
  const limiter = rateLimiter();
  const activity = await limiter.check(limitKey("login-alert", email), 49, 3600000);
  if (!activity.allowed && (await limiter.check(limitKey("login-alert-sent", email), 1, 3600000)).allowed) {
    const owner = await getDbRepo().getProfileByEmail(email);
    if (owner) await safeDispatch({
      userId: owner.id, userEmail: owner.email, type: "suspicious_activity",
      title: "Repeated sign-in attempts", message: "We observed many sign-in attempts. Review your account activity.",
    });
  }
  const accountLimit = await limiter.check(limitKey("login-account", email), 10, 900000);
  const pairLimit = await limiter.check(limitKey("login-pair", email + ":" + ip), 8, 900000);
  if (!accountLimit.allowed || !pairLimit.allowed) {
    throw new RateLimited("Rate limit exceeded.");
  }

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
      if (error?.code === "email_not_confirmed") {
        throw new AppError(403, "Verify your email before signing in.", "email_not_confirmed");
      }
      throw new Unauthorized("Invalid email or password.");
    }
    if (["owner", "reviewer"].includes(data.user.app_metadata.demo_role)) {
      if (portal === "admin") {
        await supabase.auth.signOut({ scope: "local" });
        throw new Unauthorized("Invalid administrator credentials.");
      }
      return { status: "hosted_demo" };
    }
    const profile = await getDbRepo().getProfileById(data.user.id);
    if (!profile || profile.is_demo_account || profile.account_status !== "active") {
      await supabase.auth.signOut();
      throw new Unauthorized("Invalid email or password.");
    }
    if (portal && profile.platform_role !== portal) {
      await supabase.auth.signOut({ scope: "local" });
      throw new Unauthorized("Invalid credentials for this sign-in portal.");
    }
    if (profile.mfa_enabled) {
      let verified = false;
      try {
        if (!input.totpCode) return { status: "mfa_required" };
        if (!await checkFactor(profile, input.totpCode, "login")) throw new Unauthorized("Invalid authentication code.");
        await setSessionCookie(profile.id, await proofId(supabase, profile.mfa_secret_encrypted!));
        verified = true;
      } finally {
        if (!verified) await supabase.auth.signOut({ scope: "local" });
      }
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
    await hashPassword(input.password);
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
    throw new Unauthorized("Invalid email or password.");
  }

  const creds = await localRepo.getLocalCredentials(profile.id);
  const validPassword = await verifyPassword(input.password, creds?.password_hash ?? "00".repeat(64),
    creds?.password_salt ?? "unknown-account-dummy-salt");
  if (!creds || !validPassword || profile.account_status !== "active" ||
      (profile.is_demo_account && !isDemoModeEnabled())) {
    const attempts = profile.failed_login_attempts + 1;
    await localRepo.updateProfile(profile.id, { failed_login_attempts: attempts, locked_until: null });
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
    throw new Unauthorized("Invalid email or password.");
  }

  if (portal && profile.platform_role !== portal) throw new Unauthorized("Invalid credentials for this sign-in portal.");
  if (profile.mfa_enabled) {
    if (!input.totpCode) return { status: "mfa_required" };
    if (!await checkFactor(profile, input.totpCode, "login")) throw new Unauthorized("Invalid authentication code.");
  }

  if (!creds.password_hash.startsWith("scrypt$")) {
    const upgraded = await hashPassword(input.password);
    if (!localRepo.upgradePasswordHash(profile.id, creds.password_hash, upgraded)) {
      throw new Unauthorized("Please sign in again.");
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
    mfaVerified: profile.mfa_enabled,
    expiresAt: new Date(Date.now() + SESSION_DURATION_MS).toISOString(),
  });
  await setSessionCookie(profile.id, sessionId, rawToken);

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
  if (user.mfa_enabled) throw new Unauthorized("Authentication code required.");
  const rawToken = generateRandomToken(24);
  const sessionId = crypto.randomUUID();
  await localRepo.createLocalSession({
    id: sessionId,
    userId: user.id,
    tokenHash: hashToken(rawToken),
    userAgent: await getRequestUserAgent(),
    ipAddress: await getRequestClientIp(),
    mfaVerified: false,
    expiresAt: new Date(Date.now() + SESSION_DURATION_MS).toISOString(),
  });
  await setSessionCookie(user.id, sessionId, rawToken);
  return sessionId;
}

export async function verifyEmailToken(rawToken: string): Promise<boolean> {
  return !isSupabaseConfigured() && localRepo.consumeVerificationToken(hashToken(rawToken));
}

export async function requestPasswordReset(email: string): Promise<{ resetUrlPreview?: string }> {
  const cleanEmail = email.toLowerCase();
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.resetPasswordForEmail(cleanEmail, { redirectTo: new URL("/reset-password", getAppUrl()).href });
    return {};
  }

  const profile = await localRepo.getProfileByEmail(cleanEmail);
  if (!profile || !await localRepo.getLocalCredentials(profile.id)) {
    return {};
  }
  const rawToken = generateRandomToken(24);
  const expiresAt = new Date(Date.now() + 3600 * 1000).toISOString();
  await localRepo.updateLocalCredentials(profile.id, {
    reset_token_hash: hashToken(rawToken),
    reset_token_expires_at: expiresAt,
  });
  const resetLinkPreview = `/reset-password?token=${encodeURIComponent(rawToken)}`;
  await safeDispatch({
    userId: profile.id,
    userEmail: profile.email,
    type: "password_reset",
    sensitive: true,
    title: "Password reset requested",
    message: `A password reset link was issued (expires in 60 minutes).`,
    
    emailSubject: "DigitalEstate Password Reset",
    emailBody: `Use ${new URL(resetLinkPreview, getAppUrl()).href} to reset your password.`,
  });
  return process.env.NODE_ENV === "development" && process.env.ENABLE_LOCAL_EMAIL_PREVIEWS === "true"
    ? { resetUrlPreview: new URL(resetLinkPreview, getAppUrl()).href } : {};
}

export async function completePasswordReset(
  rawToken: string,
  newPassword: string
): Promise<boolean> {
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    const { error } = rawToken.startsWith("recovery:")
      ? await supabase.auth.verifyOtp({ token_hash: rawToken.slice(9), type: "recovery" })
      : await supabase.auth.exchangeCodeForSession(rawToken);
    if (error) return false;
    const updated = await supabase.auth.updateUser({ password: newPassword });
    await supabase.auth.signOut();
    return !updated.error;
  }
  const hashed = hashToken(rawToken);
  const creds = await localRepo.findCredentialsByResetTokenHash(hashed);
  if (!creds || !creds.reset_token_expires_at) return false;
  if (new Date(creds.reset_token_expires_at).getTime() <= Date.now()) {
    return false;
  }
  const { hash, salt } = await hashPassword(newPassword);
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
  const packed = packMfaSecret(secret, user.id);
  if (user.mfa_enabled || !await getDbRepo().stageMfa(user.id, packed)) {
    throw new Conflict("MFA already enabled.");
  }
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
  const current = isSupabaseConfigured() ? null : await getCurrentSession();
  if (!fresh || !await checkFactor(fresh, code, "enable")) return false;
  if (isSupabaseConfigured()) {
    const client = await createSupabaseServerClient();
    const revoked = await client.auth.signOut({ scope: "others" });
    if (revoked.error) throw revoked.error;
    await setSessionCookie(user.id, await proofId(client, fresh.mfa_pending_secret_encrypted!));
  } else {
    if (current?.user.id === user.id) localRepo.setSessionMfa(current.sessionId, true);
    await localRepo.revokeOtherSessions(user.id, current?.sessionId ?? "");
  }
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

export async function disableMfa(user: Profile, sessionId: string, password: string, code: string) {
  if (!user.mfa_enabled || !password || !code ||
      !(await rateLimiter().check(limitKey("disable", user.id), 5, 300000)).allowed) return false;
  if (isSupabaseConfigured()) {
    const client = await createSupabaseServerClient();
    const { data, error } = await client.auth.signInWithPassword({ email: user.email, password });
    if (error || data.user?.id !== user.id) return false;
    if (!await checkFactor(user, code, "disable")) {
      await client.auth.signOut({ scope: "local" });
      return false;
    }
    const result = await client.auth.signOut({ scope: "others" });
    if (result.error) throw result.error;
    await clearSessionCookie();
  } else {
    const credentials = await localRepo.getLocalCredentials(user.id);
    if (!credentials || !await verifyPassword(password, credentials.password_hash, credentials.password_salt) ||
        !await checkFactor(user, code, "disable")) return false;
    localRepo.setSessionMfa(sessionId, false);
    await localRepo.revokeOtherSessions(user.id, sessionId);
  }
  await recordAuditEvent({ actorId: user.id, actorEmail: user.email, actorRole: user.platform_role,
    action: "auth.mfa_disabled", resourceType: "profile", resourceId: user.id, status: "success" });
  return true;
}

export async function logoutCurrentSession(): Promise<void> {
  const current = await getCurrentSession();
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.signOut();
    if (error) throw new Error("Could not sign out.");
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
