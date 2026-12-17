# DigitalEstate

**Protect what matters. Preserve what remains.**

DigitalEstate is a full-stack secure digital legacy and conditional asset management platform built with **Next.js (App Router)**, **React**, **TypeScript**, **Tailwind CSS**, **Node.js Cryptography (`AES-256-GCM`)**, and **Supabase (PostgreSQL + Auth + Row-Level Security + Private Storage)**, alongside a zero-config **Local Evaluation Mode** (`node:sqlite`).

> **Important Scope Notice:** DigitalEstate facilitates authorized information sharing and family organizational readiness. It is **not** a legally binding will, does **not** transfer legal ownership of assets, and does **not** automatically authenticate government-issued documents without an external verification integration.

---

## Key Capabilities

- **AES-256-GCM Encrypted Digital Vault:** Store references and encrypted file attachments across 11 asset categories using unique 12-byte random IVs, per-context `HKDF-SHA256` derived keys, GCM authentication tags, SHA-256 integrity digests, and magic-byte/MIME upload validation.
- **Granular Beneficiary Isolation:** Assign per-asset `view`, `download`, or `view_and_download` rules. Beneficiaries only see assets explicitly granted and released to them—never another beneficiary's records.
- **Dead Man's Switch (Periodic Safety Check-Ins):** Supports `7`, `15`, `30`, `60`, `90`, or custom intervals. Missed check-ins escalate to *Verification Required* after the grace period and **never automatically release private documents**.
- **Multi-Person Verification Engine:** Enforces transactional quorum approvals (default: 2 independent trusted verifiers), private encrypted supporting evidence, anti-self-approval, anti-duplicate voting, configurable waiting periods, owner cancellation before release, and grant revocation.
- **Interactive DigitalEstate Trust Graph:** Permission-scoped `@xyflow/react` relationship graph connecting estate owners, assets, beneficiaries, verifiers, and active emergency requests.
- **Estate Readiness Score (0–100):** Rule-based breakdown across asset coverage, assigned beneficiaries, appointed verifiers, check-in configuration, and account security posture.
- **Encrypted Personal Legacy Messages & Revocable QR Emergency Cards:** Conditional personal messages encrypted at rest, plus random-token public emergency cards (`/emergency-card/[token]`) that expose only owner-selected blood group, allergy, and emergency-contact fields and log public views.
- **Asset Discovery & Nominee Review:** Extract institution, asset category, and masked reference from pasted text or an ephemeral PDF parse; the owner confirms every suggestion before it enters the vault. Compare institutional nominees with accepted plan beneficiaries.
- **Family Readiness Tools:** Track recurring payments and cancellation priorities, follow insurance/bank/EPF claim checklists, and review stale records and verifier response risks annually.
- **Time-Boxed Incapacity Delegation:** Owners explicitly activate delegates for selected task categories for up to 30 days. Delegates receive no vault, file, account, or payment-system access.
- **Append-Only Audit Logs:** Protected activity trail recording authentication, vault operations, check-ins, verification votes, grant releases, and misuse reports.
- **Isolated Demonstration Mode (`/demo`):** Interactive development evaluation panel for testing multi-role workflows (hard-disabled whenever `NODE_ENV=production` or Supabase is configured).

---

## User Roles

| Role | Primary Routes | Scope & Boundaries |
| :--- | :--- | :--- |
| **Estate Owner** | `/dashboard`, `/dashboard/vault`, `/dashboard/beneficiaries`, `/dashboard/verifiers`, `/dashboard/checkins`, `/dashboard/requests`, `/dashboard/trust-graph`, `/dashboard/legacy-messages`, `/dashboard/emergency-card`, `/dashboard/asset-discovery`, `/dashboard/nominees`, `/dashboard/incapacity`, `/dashboard/subscriptions`, `/dashboard/claim-checklists`, `/dashboard/annual-review`, `/dashboard/activity`, `/dashboard/notifications`, `/dashboard/settings` | Full estate lifecycle management, owner-confirmed inventory updates, emergency-card field selection, task-limited delegation, and annual review. |
| **Beneficiary** | `/beneficiary`, `/invitations/accept` | Accepts invitations, submits emergency access requests with private evidence, tracks status, and accesses only authorized released assets. |
| **Trusted Verifier** | `/verifier`, `/invitations/accept` | Reviews emergency requests and private supporting evidence, casts approve/reject/request-info votes, and views verification history without gaining vault contents access. |
| **Temporary Delegate** | `/delegated/tasks` | Views only tasks explicitly authorized by an owner while the delegation remains active. |
| **System Administrator** | `/admin` | Monitors platform operational statistics, account status, and misuse reports with no standard UI path to read decrypted user documents. |

---

## Technology Stack

- **Frontend:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Radix UI Primitives, Framer Motion, Lucide Icons, Recharts, React Flow (`@xyflow/react`)
- **Backend & Validation:** Next.js API Route Handlers, Zod v4, Node.js `node:crypto` (`AES-256-GCM`, `HKDF-SHA256`, `scrypt`, HMAC-SHA256)
- **Database & Auth:**
  - **Cloud Mode:** Supabase (PostgreSQL, Auth, Row-Level Security, Private Storage buckets)
  - **Local Evaluation Mode:** Zero-config `node:sqlite` + local `AES-256-GCM` encrypted private disk storage (`.digitalestate/`)
- **Testing:** Vitest (unit & integration), Playwright (end-to-end browser verification)

---

## Security & Trust Model

- **Server-Side Encryption:** `VAULT_ENCRYPTION_KEY` (64-character hex master secret) is stored solely in server environment variables, never persisted in PostgreSQL/SQLite or exposed to client bundles. Context-specific keys are derived via `HKDF-SHA256` in [`src/lib/security/crypto.ts`](src/lib/security/crypto.ts).
- **Workflow & RPC Hardening:** In Supabase Cloud deployments, `supabase/migrations/004_secure_workflow.sql` restricts `cast_verification_vote` and `finalize_waiting_period_release` execution to `service_role` and revokes direct client mutations on `verification_votes` and `access_requests`.
- **Credential Hygiene Warning:** DigitalEstate is designed to store asset references, masked account identifiers, policies, and recovery instructions—not banking passwords, payment PINs, OTPs, or cryptocurrency seed phrases.
- **Secret Exclusion:** Real credentials belong only in `.env.local` (already gitignored). Never commit `.env.local` or `.digitalestate/`.

---

## Quick Start (Local Evaluation Mode)

### Run with Docker Compose

Run `docker compose up --build` and open [the demo](http://localhost:3000/demo). Select **Reset Demo Data** to seed the example accounts. Compose publishes the development server on loopback only. SQLite, encrypted files and generated development keys share the `evaluation` volume. Use fictional data only. Run `docker compose down` to stop while retaining data. Adding `-v` permanently deletes the volume and its keys.

### Run with Node.js 24 and npm

Local Evaluation Mode requires no external cloud services and runs entirely on local `node:sqlite` + encrypted disk storage.

1. **Clone the repository and install dependencies:**
   ```bash
   git clone https://github.com/vasishtaaa/Digital-Estate.git
   cd Digital-Estate
   npm ci
   ```

2. **Create `.env.local` from `.env.example`:**
   - macOS / Linux:
     ```bash
     cp .env.example .env.local
     ```
   - Windows PowerShell:
     ```powershell
     Copy-Item .env.example .env.local
     ```

3. **Run this twice to generate independent 64-character hex secrets** for `VAULT_ENCRYPTION_KEY` and `AUTH_SESSION_SECRET` in `.env.local`:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
   *(Optional)* Set `ENABLE_DEMO_MODE=true` in `.env.local` if you want to explore `/demo` locally in development.

4. **Start the development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

5. **Explore Interactive Demo Mode (Optional, Dev Only):**
   Visit [http://localhost:3000/demo](http://localhost:3000/demo) (or run `npm run db:seed-demo`) to explore multi-role estate workflows, unauthorized access probes, Dead Man's Switch transitions, and append-only audit logs.

---

## Connecting Supabase Cloud (Production)

1. Create a Supabase project at [https://supabase.com](https://supabase.com).
2. Run all eight required migrations in order inside the Supabase SQL Editor:
   1. `supabase/migrations/001_schema.sql` — 20 relational tables, constraints, and triggers
   2. `supabase/migrations/002_storage_and_rls.sql` — Private storage buckets (`vault-files`, `evidence-files`, `legacy-attachments`) and Row-Level Security policies
   3. `supabase/migrations/003_verification_engine.sql` — Transactional verification and waiting-period release RPC functions
   4. `supabase/migrations/004_secure_workflow.sql` — Restricts workflow RPCs to `service_role` and locks down direct table writes
   5. `supabase/migrations/005_scoped_demo.sql` — Scoped hosted demo
   6. `supabase/migrations/006_security_hardening.sql` — Server-only writes and workflow safeguards
   7. `supabase/migrations/007_reuse_deleted_email.sql` — Allow fresh signup after Auth deletion while preserving the old vault
   8. `supabase/migrations/008_phase_five_features.sql` — Emergency card preferences and estate feature records

   On staging, follow `supabase/tests/rls-hardening.md` to check historical data and validate constraints. Run `supabase/verify_hardening.sql` and require every row to pass before deploying. Never skip 004, which restricts voting and release to the service role.

3. Populate `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `VAULT_ENCRYPTION_KEY`, and `AUTH_SESSION_SECRET` in `.env.local` (or Vercel Environment Variables).
4. Ensure `ENABLE_DEMO_MODE=false` in production environments.

---

## Repository Structure

```text
├── docs/                  # Architecture, ER diagrams, module specs, security & test docs
├── public/brand/          # Brand SVG mark and wordmark assets
├── src/
│   ├── app/               # Next.js App Router pages, portals, and API route handlers
│   ├── components/        # UI primitives, shell layouts, Trust Graph, and demo components
│   ├── lib/
│   │   ├── db/            # Repository abstraction + Supabase & node:sqlite adapters
│   │   ├── security/      # AES-256-GCM / HKDF crypto, TOTP MFA, rate limiting, upload checks
│   │   ├── services/      # Vault, check-ins, verification engine, graph, legacy, emergency card
│   │   ├── storage/       # Private encrypted storage adapter
│   │   ├── supabase/      # Supabase browser, server, and proxy clients
│   │   └── validation/    # Zod request/input schemas
│   ├── scripts/           # Local evaluation demo seed script
│   └── types/             # TypeScript database and domain types
├── supabase/migrations/   # Ordered PostgreSQL, RLS, storage, and RPC migrations (001–008)
└── tests/                 # Vitest unit/integration tests and Playwright E2E test suite
```

---

## Scripts & Verification Commands

```bash
npm run dev          # Start Next.js dev server (Turbopack)
npm run build        # Create production build
npm run start        # Run production server
npm run typecheck    # Run TypeScript compiler checks (tsc --noEmit)
npm run lint         # Run ESLint across the repository
npm test             # Run Vitest unit & integration test suite
npm run test:coverage # Check src/lib coverage and write coverage/index.html
npm run test:e2e     # Run Playwright end-to-end browser suite
bash verify-fixes.sh # Check remediation markers and run focused regression tests
npm run db:seed-demo # Seed local evaluation demonstration dataset
```

---

## Documentation Suite

- [01 — Project Overview & Requirements](docs/01-project-overview-and-requirements.md)
- [02 — Architecture & Mermaid Diagrams](docs/02-architecture-and-diagrams.md)
- [03 — Database Design & ER Diagram](docs/03-database-design.md)
- [04 — Modules & Implementation Details](docs/04-modules-and-implementation.md)
- [05 — Security, Testing, Limitations & References](docs/05-security-testing-and-conclusions.md)
- [Project Status Summary](PROJECT_STATUS.md)

## Hourly safety checks

Apply migration 006 after 001–005 before enabling the scheduler on Supabase. Generate a unique secret with `openssl rand -hex 32` and set it as `CRON_SECRET` in the Production server environment. Production uses an external scheduler by default. The Vercel deployment config leaves its cron registry empty for external scheduling and previews.

For Supabase Cron, enable `pg_cron` and `pg_net`, save the canonical production HTTPS endpoint ending in `/api/cron/checkins` as `checkin_url`, and save the same production secret as `checkin_secret` in Supabase Vault. Register the hourly schedule below. Use a single scheduler per production environment. Monitor non-2xx responses and reconcile missing notifications before retrying. The hourly job retries recorded critical email failures up to five times.

```sql
select cron.schedule('estate-checkins', '0 * * * *', $job$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name='checkin_url'),
    headers := jsonb_build_object('Authorization', 'Bearer ' ||
      (select decrypted_secret from vault.decrypted_secrets where name='checkin_secret')),
    body := '{}'::jsonb
  );
$job$);
```

On a Vercel plan that supports hourly jobs, set `CHECKIN_SCHEDULER=vercel` in Production to use the native hourly schedule. Turn off the external schedule when switching to the native scheduler.

### Verified estate roles
Verify your email before viewing or accepting invitations, requesting access, uploading evidence, voting or opening a shared file. Accepted roles belong to the verified account ID. Local production registration requires SMTP or Resend delivery credentials. Only development registration responses include a verification preview.

### Authenticator security
Enrollment becomes active only after a valid code. Each code is single-use. Wait for a new code after signing in before disabling MFA. Disabling requires the current password and a fresh code and revokes other sessions. Apply migration 006 before using this version with Supabase.

### Emergency access decisions
A rejection ends review only if the remaining eligible verifiers cannot meet the required approval count. Approval closes voting and starts the waiting period once. Release requires a current quorum and active permissions. Messages restricted to incapacity or death remain sealed for other emergencies. Cancellation and release are mutually exclusive.

### Vault keys and local sessions

The server can read historical key IDs from `VAULT_ENCRYPTION_KEYS` and uses `VAULT_ENCRYPTION_KEY_ID` for new writes. Single-key installations continue to work. See the [rotation procedure](docs/05-security-testing-and-conclusions.md#rotating-vault-keys) before changing keys. Local users sign in again after this upgrade and after 24 hours of inactivity. Local sessions expire seven days after sign-in.

Asset descriptions, institutions and masked references are encrypted on write. Existing assets migrate when edited.

Vault files, evidence and legacy attachments share the estate quota. Set `CLAMAV_HOST` and optionally `CLAMAV_PORT` to enable malware scanning before storage.

Unexpected API errors include a request ID for support. Private storage and database error messages stay on the server.

Production QR codes and email links require a public HTTPS origin in `NEXT_PUBLIC_APP_URL`. On Vercel the project production hostname takes precedence when supplied.

Editing the check-in schedule preserves the current deadline, reminders and grace period. Confirming a check-in starts the next interval.

Registration creates the primary estate. Dashboard reads leave accounts without one empty. Migration 006 designates the earliest existing estate per owner as primary, using the estate ID to break timestamp ties. All other estates are preserved.

The beneficiary overview lists released letter titles. Opening a letter checks access again and decrypts its body on demand.

Local email verification links expire 24 hours after issue. Opening the link shows a confirmation button. Submitting it verifies the email address once.

## Verification from a clean checkout

Use Node.js 24 and run `npm ci`, `npm run lint`, `npm run typecheck`, `npm run test:coverage` and `npm run build`. These checks need no local environment file. Vitest measures all TypeScript in `src/lib` and requires 65% lines, 61% statements, 57% functions and 55% branches.

Install Google Chrome and leave port 3100 free for `npm run test:e2e`. The browser suite starts an isolated development server and stores disposable data under `test-results/`. Visual baselines use Windows Chrome. GitHub Actions also checks dependencies with npm audit and starts the Compose service on each pull request and push to main.

Successful GitHub Production deployment events trigger a smoke test of the public landing and login pages at https://digital-estate-nu.vercel.app. Update .github/workflows/production.yml if the production domain changes.
