# DigitalEstate — Modules & Implementation Details

## 1. Application Modules Breakdown

### Module 1: Authentication & Session Security (`/login`, `/register`, `/forgot-password`, `/reset-password`, `/dashboard/settings`)
- Supports **Supabase Authentication** (`@supabase/ssr`) when cloud credentials are configured, and real **`scrypt` salted password hashing + HMAC-SHA256 signed HTTP-only cookies** in Local Evaluation Mode.
- Enforces password complexity via Zod, account lockout after repeated failed logins (`5` attempts -> 15-minute lock), email verification tokens, password reset tokens, and RFC 6238 **6-digit TOTP Multi-Factor Authentication** with encrypted secrets.

### Module 2: Digital Vault (`/dashboard/vault`, `/dashboard/vault/new`, `/dashboard/vault/[assetId]`)
- Supports all **11 required categories** (`bank_account`, `insurance_policy`, `investment`, `property_document`, `loan_liability`, `business_document`, `digital_recovery`, `personal_document`, `legal_document`, `personal_message`, `other`).
- Warns and blocks inputs containing unrestricted banking passwords, ATM/UPI PINs, OTPs, or cryptocurrency seed phrases.
- Validates drag-and-drop uploads by extension allowlist, MIME type, size limit (20 MB), and binary magic bytes; encrypts buffers via AES-256-GCM with per-context HKDF keys; serves safe previews with `Content-Security-Policy: sandbox`.

### Module 3: Beneficiary Management (`/dashboard/beneficiaries`, `/invitations/accept`, `/beneficiary`)
- Sends email invitations backed by hashed tokens (14-day expiry) with accept, decline, and full revocation workflows.
- Assigns granular `view`, `download`, or `view_and_download` permissions per asset.
- Enforces strict cross-beneficiary isolation: a beneficiary never sees another beneficiary's assets or files.

### Module 4: Trusted Verifier Management (`/dashboard/verifiers`, `/verifier`)
- Appoints independent verifiers with default 2-approval quorum.
- Blocks self-approval (a requester cannot vote on their own claim) and blocks duplicate votes via unique database constraints and transactional checks.
- Verifiers never automatically view the owner's private vault documents.

### Module 5: Dead Man's Switch (`/dashboard/checkins`)
- Supports `7`, `15`, `30`, `60`, `90`, and `custom` day intervals plus configurable grace periods.
- Confirming a check-in resets the schedule via authenticated POST request.
- Missed check-ins send reminders and transition the estate to `verification_required` after grace expiration—**never automatically releasing private documents**.

### Module 6 & 7: Emergency Access Requests & Multi-Person Verification Engine (`/beneficiary`, `/dashboard/requests`, `/verifier`)
- Beneficiaries submit requests exclusively for assets assigned to them, optionally attaching private AES-256-GCM encrypted supporting evidence (death certificate, medical records, affidavits).
- Estate owners receive immediate notifications and can cancel fraudulent requests prior to final release.
- Atomic server-side transactions (`castVerificationVoteAtomic` / PostgreSQL `cast_verification_vote` and `finalizeWaitingPeriodReleaseAtomic` / `finalize_waiting_period_release`) verify quorum satisfaction, non-cancellation, active permissions, and waiting-period expiration before creating 30-day time-limited `access_grants`.

### Module 8: Plan Intelligence & DigitalEstate Trust Graph (`/dashboard/trust-graph`)
- The owner view flags unassigned assets, beneficiaries without linked accounts, verifier threshold shortfalls, a single accepted verifier, and vault records not updated in over 365 days. Its 0–100 Plan Health Score links each finding to a relevant fix page.
- `@xyflow/react` v13 displays scoped relationships with color-coded conflict nodes and direct fix links. The server-side graph builder (`buildScopedTrustGraph`) continues to scope node data to the viewer's exact role (`owner`, `beneficiary`, or `verifier`).
- A read-only emergency simulator shows check-in, grace, request, independent verifier quorum, waiting-period, and release stages. It previews only each accepted beneficiary's explicitly assigned assets and permission levels; it never creates requests, grants, or file changes. Missed check-ins alone never release private documents.

### Module 9: Estate Readiness Score (`/dashboard`)
- Rule-based 0–100 score: Essential assets (`25`), Beneficiaries (`25`), Trusted verifiers (`20`), Safety check-ins (`15`), Security settings & emergency card (`15`). Clearly labeled as an organizational indicator rather than a legal evaluation.

### Module 10: Personal Legacy Messages (`/dashboard/legacy-messages`)
- Encrypts message body text and optional file attachments with AES-256-GCM; supports `draft`, `sealed`, `released`, and `revoked` states synchronized with verified access grants.

### Module 11: Notifications & Email Simulator (`/dashboard/notifications`)
- Dispatches in-app alerts across 10 security/lifecycle event types. When `EMAIL_PROVIDER` credentials (`resend` or `smtp`) are absent, records clearly labeled `[Dev Email Simulator]` previews without claiming live email delivery.

### Module 12: Append-Only Audit Logs (`/dashboard/activity`)
- Logs authentication, uploads, downloads, denials, permission changes, check-ins, votes, and revocations while stripping sensitive fields; protected against `UPDATE` and `DELETE` by database triggers.

### Module 13: QR Emergency Information Card (`/dashboard/emergency-card`, `/emergency-card/[token]`)
- Generates QR codes (`qrcode`) pointing to a revocable random URL token displaying only explicit emergency contacts and medical notes—never vault contents.

### Module 14: Administration, Delegation & Isolated Demonstration Mode (`/admin`, `/admin-login`, `/delegated/tasks`, `/demo`)
- **System Admin Portal (`/admin`, `/admin-login`):** Platform account status, operational metrics, and misuse-report oversight without access to decrypted user vault attachments.
- **Delegated Tasks View (`/delegated/tasks`):** Scoped read-only view for active delegates without vault, file, or payment access.
- **Isolated Demo (`/demo`):** Provides 6 fictional personas (1 Owner, 2 Beneficiaries, 2 Verifiers, 1 Admin), 5 fictional assets with encrypted PDFs, simulated missed check-in / grace / waiting-period transitions, unauthorized access probe, and full demo reset. Hard-disabled outside development/test and when Supabase is configured.

---

## 2. Original Non-Copyright Brand Logo

DigitalEstate uses the Crownstone arch and keyhole for its wordmark, favicon, and loading view. Shield icons distinguish sealed, pending, and released states in the estate interface.

### Automated safety checks
Hourly sweeps remind owners three days and one day before a deadline and daily during grace, capped at 32 reminders per cycle. An overdue check-in starts grace. Expiry alerts accepted verifiers without releasing documents. Production requires CRON_SECRET. See README for setup.

### Verified estate roles
Verify your email before viewing or accepting invitations, requesting access, uploading evidence, voting or opening a shared file. Accepted roles belong to the verified account ID. Local production registration requires SMTP or Resend delivery credentials. Only development registration responses include a verification preview.

### Authenticator security
Enrollment becomes active only after a valid code. Each code is single-use. Wait for a new code after signing in before disabling MFA. Disabling requires the current password and a fresh code and revokes other sessions. Apply migration 006 before using this version with Supabase.

### Emergency access decisions
A rejection ends review only if the remaining eligible verifiers cannot meet the required approval count. Approval closes voting and starts the waiting period once. Release requires a current quorum and active permissions. Messages restricted to incapacity or death remain sealed for other emergencies. Cancellation and release are mutually exclusive.
