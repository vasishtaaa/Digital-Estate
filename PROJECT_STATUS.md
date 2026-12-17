# DigitalEstate — Project Status

> Status: **Complete & Verified**

## Active Runtime Architecture
- **Production / Cloud Target:** Supabase (all required migrations below) + Next.js App Router + Vercel.
- **Zero-Config Evaluation Mode:** Automatically uses Node.js `node:sqlite` (`.digitalestate/digitalestate.db`), `scrypt` salted authentication, HMAC-SHA256 signed HTTP-only cookies, and AES-256-GCM encrypted private disk storage (`.digitalestate/storage/`) when Supabase environment variables are unset.

## Completed Phases
- [x] **Phase 1 — Foundation:** Next.js 16.4.6 + React 19.3.1 + TypeScript + Tailwind CSS v4 + original non-copyright SVG brand logo (`public/brand/`, `src/app/icon.svg`, `src/components/brand/logo.tsx`) + `.env.example`.
- [x] **Phase 2 — Database & Auth:** 20 core PostgreSQL tables plus add-on demo, rate-limit, and feature tables with RLS and atomic RPCs (`001`–`009`), mirrored relational SQLite schema, registration, login, email verification, password recovery, TOTP MFA, session management, and rate limiting.
- [x] **Phase 3 — Core Functionality:** Digital Vault across 11 asset categories, AES-256-GCM encrypted file upload/preview/download with magic-byte validation, beneficiary & verifier invitations, and per-asset View/Download permissions.
- [x] **Phase 4 — Emergency Workflow:** Dead Man's Switch (`7/15/30/60/90/custom` intervals, grace periods, zero auto-release), private encrypted evidence, transactional Multi-Person Verification Engine, waiting period enforcement, owner cancellation, grant revocation, and trigger-protected append-only `audit_logs`.
- [x] **Phase 5 — Advanced Features:** Scoped `@xyflow/react` DigitalEstate Trust Graph, rule-based 0–100 Estate Readiness Score, encrypted Personal Legacy Messages, Notifications + Dev Email Simulator, revocable QR Emergency Information Cards, and isolated University Demo Control Panel (`/demo`).
- [x] **Phase 6 — UI Refinement:** Crownstone dual-theme support (`#000000` / `#141311` / `#EDCB8A` dark and `#FAF7EF` / `#FFFEFA` / `#795013` light), responsive mobile navigation, loading skeletons, empty states, and inline confirmation feedback.
- [x] **Phase 7 — Testing:**
  - `npm run test:coverage`: Vitest unit and integration suites (`tests/unit/`, `tests/integration/`)
  - `npm run typecheck`: `tsc --noEmit`
  - `npm run lint`: `eslint .`
  - `npm run check:contrast`: WCAG contrast checks in light and dark themes
  - `npm run build`: Next.js 16.4.6 production build
  - `npm run test:e2e`: Playwright Chrome accessibility, visual baseline, and workflow suites (`tests/e2e/`)
  - `bash verify-fixes.sh`: static security markers and targeted regression checks
- [x] **Phase 8 — Documentation:** Full documentation suite (`docs/01` through `docs/05`) with Mermaid diagrams and `README.md`.

## Known Constraints & Operational Notes
- Demonstration Mode (`/demo`, `/api/demo`) is explicitly blocked whenever `NODE_ENV === "production"` (`ENABLE_DEMO_MODE` evaluated strictly in non-production).
- Email delivery uses a clearly labeled Development Notification Simulator unless `EMAIL_PROVIDER` (`resend` / `smtp`) credentials are configured.

### Automated safety checks
Hourly sweeps remind owners three days and one day before a deadline and daily during grace, capped at 32 reminders per cycle. An overdue check-in starts grace. Expiry alerts accepted verifiers without releasing documents. Production requires CRON_SECRET. See README for setup.

### Verified estate roles
Verify your email before viewing or accepting invitations, requesting access, uploading evidence, voting or opening a shared file. Accepted roles belong to the verified account ID. Local production registration requires SMTP or Resend delivery credentials. Only development registration responses include a verification preview.

### Authenticator security
Enrollment becomes active only after a valid code. Each code is single-use. Wait for a new code after signing in before disabling MFA. Disabling requires the current password and a fresh code and revokes other sessions. Apply migration 006 before using this version with Supabase.

## Required Supabase migrations

Apply in order from `supabase/migrations/`. Never skip the service-role restrictions in 004.

1. `001_schema.sql`
2. `002_storage_and_rls.sql`
3. `003_verification_engine.sql`
4. `004_secure_workflow.sql`
5. `005_scoped_demo.sql`
6. `006_security_hardening.sql`
7. `007_reuse_deleted_email.sql`
8. `008_phase_five_features.sql`
9. `009_hardening_followup.sql`

Validate historical rows using `supabase/tests/rls-hardening.md`, then require every check in `supabase/verify_hardening.sql` to pass on staging.

### Emergency access decisions
A rejection ends review only if the remaining eligible verifiers cannot meet the required approval count. Approval closes voting and starts the waiting period once. Release requires a current quorum and active permissions. Messages restricted to incapacity or death remain sealed for other emergencies. Cancellation and release are mutually exclusive.

Local password hashes upgrade on successful login. Vault records carry a key ID and new encrypted files authenticate their record ID. Operators can migrate existing encrypted data with the key rotation utility.

Asset metadata encryption, removal of direct authenticated asset reads, and Phase 5 features (`estate_feature_records` and emergency card visibility flags) require all migrations `001`–`009` in Supabase (`006_security_hardening.sql`, `008_phase_five_features.sql`, and `009_hardening_followup.sql`).

Uploads now enforce byte limits while reading the request and reserve estate storage before saving encrypted files. Evidence uploads accept up to ten files per open request.

Public API error handling distinguishes access denials, missing records, validation errors and workflow conflicts. Estate permission revocation checks the owning estate in the database update.

Production QR codes and email links require a public HTTPS origin in `NEXT_PUBLIC_APP_URL`. On Vercel the project production hostname takes precedence when supplied.

Editing the check-in schedule preserves the current deadline, reminders and grace period. Confirming a check-in starts the next interval.

Registration creates the primary estate. Dashboard reads leave accounts without one empty. Migration 006 designates the earliest existing estate per owner as primary, using the estate ID to break timestamp ties. All other estates are preserved.

The beneficiary overview lists released letter titles. Opening a letter checks access again and decrypts its body on demand.

Local email verification links expire 24 hours after issue. Opening the link shows a confirmation button. Submitting it verifies the email address once.
