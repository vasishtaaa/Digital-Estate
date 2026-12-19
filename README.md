<div align="center">
  <img src="public/brand/digitalestate-mark.svg" alt="DigitalEstate emblem" width="56" height="56" />
  <h1>DigitalEstate</h1>
  <p><strong>Protect what matters. Preserve what remains.</strong></p>
  <p>
    Encrypted digital legacy vault and conditional emergency asset release platform built with
    Next.js 16, React 19, TypeScript, Node.js Cryptography, Supabase, and zero-config SQLite.
  </p>
  <p>
    <a href="https://github.com/vasishtaaa/Digital-Estate/actions/workflows/verify.yml">
      <img src="https://github.com/vasishtaaa/Digital-Estate/actions/workflows/verify.yml/badge.svg" alt="Verify workflow status" />
    </a>
    <a href="https://digital-estate-nu.vercel.app">
      <img src="https://img.shields.io/badge/Production-Vercel-10B981" alt="Live deployment on Vercel" />
    </a>
    <img src="https://img.shields.io/badge/Node.js-%3E%3D24-339933" alt="Node.js 24+" />
    <img src="https://img.shields.io/badge/Next.js-16-000000" alt="Next.js 16" />
  </p>
  <p>
    <a href="https://digital-estate-nu.vercel.app">Live App</a> ·
    <a href="#how-conditional-release-works">Release Lifecycle</a> ·
    <a href="#quick-start">Quick Start</a> ·
    <a href="#production-deployment-supabase--vercel">Supabase & Vercel</a> ·
    <a href="#documentation-suite">Docs</a>
  </p>
</div>

---

DigitalEstate bridges private everyday record keeping and controlled emergency access for families. Instead of storing shared cloud drives or handing out raw passwords, estate owners organize encrypted documents and assign strict per-asset rules that only unlock after missed check-ins, independent verifier quorum review, private evidence checks, and an owner-cancellable waiting period.

> **Important Scope Notice:** DigitalEstate facilitates authorized information sharing and organizational readiness. It is **not** a legally binding will, does **not** transfer legal asset ownership, and does **not** independently verify government-issued documents without an external verification integration.

---

## Why DigitalEstate?

| Problem in Traditional Storage | How DigitalEstate Solves It |
| :--- | :--- |
| **All-or-nothing cloud sharing** | Granular per-asset `view`, `download`, or `view_and_download` rules isolate what each beneficiary sees. |
| **Auto-release after missed emails** | Dead Man's Switch moves to **Verification Required** after a grace period and **never auto-releases private documents**. |
| **Single point of fraud or coercion** | Transactional multi-person quorum voting (default: 2 independent verifiers), self-approval block, and owner cancellation prior to grant issuance. |
| **Fragile local-only security** | Server-side `AES-256-GCM` encryption with `HKDF-SHA256` subkeys, magic-byte upload checks, sliding-window rate limiting, and append-only audit logs. |
| **Heavy setup just to evaluate** | Runs zero-config locally via `node:sqlite` + local encrypted disk storage, or in Docker Compose, with full PostgreSQL + RLS parity for Supabase Cloud. |

---

## How Conditional Release Works

```mermaid
flowchart LR
  Owner["Estate Owner"] -->|"1. Encrypts files (AES-256-GCM) & assigns permissions"| Vault["Encrypted Vault"]
  Owner -->|"2. Configures check-in interval + grace period"| Switch["Dead Man's Switch"]
  Switch -->|"Missed check-in + expired grace (no auto-release)"| Review["Verification Required"]
  Ben["Nominated Beneficiary"] -->|"3. Requests assigned assets + private evidence"| Req["Access Request"]
  Review --> Req
  Req -->|"4. Independent quorum vote (no self/duplicate votes)"| Ver["Trusted Verifiers"]
  Ver -->|"Quorum approved"| Wait["Waiting Period (Owner can cancel)"]
  Wait -->|"Timer expires cleanly"| Grant["Time-Limited Access Grant (Revocable)"]
```

Every transition across roles writes to trigger-protected, append-only `audit_logs`. Unassigned assets stay encrypted and inaccessible.

---

## Key Features

- **Encrypted Digital Vault (11 Asset Categories):** Organize bank references, insurance policies, investments, property deeds, liabilities, business records, recovery instructions, legal/personal files, and letters. Files and sensitive asset metadata use server-side `AES-256-GCM` with 12-byte random IVs, per-context `HKDF-SHA256` subkeys, `SHA-256` checksums, byte-capped uploads (`20 MB`), extension/MIME/magic-byte validation, and optional ClamAV scanning (`CLAMAV_HOST`).
- **Role-Isolated Workspaces:**
  - **Owner Portal (`/dashboard`):** Vault, Beneficiaries, Trusted Verifiers, Interactive Trust Graph (`@xyflow/react`), Readiness Score (`0–100`), Safety Check-ins, Emergency Requests, Legacy Messages, Emergency Card, Notifications, Activity Logs, and Account Settings.
  - **Beneficiary Portal (`/beneficiary`):** Estate assignments overview, emergency access submission, encrypted evidence upload (up to 10 files per open request), status tracking, and time-limited document access.
  - **Trusted Verifier Console (`/verifier`):** Evidence review, quorum voting (`approve`, `reject`, `request_more_evidence`), and audit history without unrestricted vault browsing.
  - **Delegated Tasks (`/delegated/tasks`):** Time-boxed operational task checklist visible only while owner delegation is active.
  - **System Administrator (`/admin`):** Operational telemetry, account status controls, and misuse reports with zero standard UI path to decrypt private user documents.
- **Periodic Safety Check-Ins (Dead Man's Switch):** Configurable `7`, `15`, `30`, `60`, `90`-day, or custom intervals with scheduled hourly reminders (`/api/cron/checkins`), grace periods, and zero automatic file release.
- **Encrypted Personal Legacy Messages:** Conditional letters with encrypted text and attachments restricted to emergency release rules (`upon_emergency_grant`, `upon_incapacity_or_death`, etc.).
- **Revocable QR Emergency Contact Cards:** Random-token public endpoints (`/emergency-card/[token]`) revealing only owner-chosen emergency contacts, allergies, or blood group while blocking search engine indexing (`X-Robots-Tag: noindex`).
- **Accessibility & Localization:** Built with `English`, `తెలుగు` (Telugu), and `हिन्दी` (Hindi) translations, an **Easy mode** toggle for larger typography and targets, Crownstone light/dark contrast verification (`182` automated WCAG contrast checks), and Playwright `@axe-core/playwright` accessibility coverage.
- **Isolated Demo Mode (`/demo`):** Interactive multi-role walkthrough sandbox for local evaluation only — automatically blocked with HTTP `403` whenever `NODE_ENV=production` or cloud credentials are active.

---

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | Next.js 16 (App Router), React 19, TypeScript 5, Tailwind CSS v4, Radix UI Primitives, Framer Motion, Lucide Icons, Recharts, React Flow (`@xyflow/react`) |
| **Backend** | Next.js Route Handlers, `src/proxy.ts` session/header/origin guard, Zod v4 validation, Node.js `node:crypto` (`AES-256-GCM`, `HKDF-SHA256`, `scrypt`, HMAC-SHA256) |
| **Data & Storage (Dual Adapter)** | **Cloud:** Supabase PostgreSQL (20 core + add-on tables, RLS, RPCs, Private Storage) · **Local Eval:** `node:sqlite` + local AES-256-GCM encrypted disk storage (`.digitalestate/`) |
| **Quality & Security** | Vitest (unit & integration coverage), Playwright + `axe-core` (Chromium E2E + visual baselines), static remediation check script (`verify-fixes.sh`), GitHub Actions + Vercel |

---

## Quick Start

DigitalEstate supports three startup workflows depending on your environment.

### Option 1: Docker Compose (Fastest Evaluation)

```bash
docker compose up --build
```

Open **[http://127.0.0.1:3000/demo](http://127.0.0.1:3000/demo)** (bound to loopback only) and choose **Reset Demo Data** to seed fictional accounts and test the full 17-step lifecycle. Data and generated dev keys persist in the `evaluation` Docker volume (`docker compose down -v` resets them permanently).

### Option 2: Local Node.js 24 (`node:sqlite`, Zero Cloud Setup)

1. **Clone and install:**
   ```bash
   git clone https://github.com/vasishtaaa/Digital-Estate.git
   cd Digital-Estate
   npm ci
   ```

2. **Create `.env.local` from `.env.example`:**
   ```bash
   cp .env.example .env.local
   ```
   *(Windows PowerShell: `Copy-Item .env.example .env.local`)*

3. **Generate two independent 64-character hex secrets** for `VAULT_ENCRYPTION_KEY` and `AUTH_SESSION_SECRET` in `.env.local`:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
   Set `ENABLE_DEMO_MODE=true` in `.env.local` if you want to explore `/demo` in development.

4. **Start the development server:**
   ```bash
   npm run dev
   ```
   Visit **[http://localhost:3000](http://localhost:3000)** (or **[http://localhost:3000/demo](http://localhost:3000/demo)**; optional CLI seed: `npm run db:seed-demo`).

---

## Production Deployment (Supabase + Vercel)

### 1. Database & Storage Migrations

Create a project on [Supabase](https://supabase.com) and apply all nine **required** migrations in exact order via the SQL Editor (see [`supabase/migrations/`](supabase/migrations)):

1. `001_schema.sql` — 20 core relational tables, constraints, and triggers
2. `002_storage_and_rls.sql` — Private buckets (`vault-files`, `evidence-files`, `legacy-attachments`) and Row-Level Security
3. `003_verification_engine.sql` — Transactional verification and release RPC functions
4. `004_secure_workflow.sql` — Restricts workflow RPCs to `service_role` and locks direct table writes
5. `005_scoped_demo.sql` — Scoped demo schema isolation
6. `006_security_hardening.sql` — Hardened RLS, `rate_limits`, summary views, and immutable audit guards
7. `007_reuse_deleted_email.sql` — Safe account re-registration after Auth deletion
8. `008_phase_five_features.sql` — Emergency card visibility preferences and `estate_feature_records`
9. `009_hardening_followup.sql` — Composite owner FK validation, pinned `search_path`, and feature constraints

Follow [`supabase/tests/rls-hardening.md`](supabase/tests/rls-hardening.md) when upgrading existing databases and verify [`supabase/verify_hardening.sql`](supabase/verify_hardening.sql) returns `pass = true` on every assertion before routing traffic. **Never skip `004_secure_workflow.sql`**.

### 2. Required Environment Variables

Configure these in `.env.local` or Vercel Project Environment Variables (full reference in [`.env.example`](.env.example)):

| Variable | Purpose |
| :--- | :--- |
| `NEXT_PUBLIC_APP_URL` | Canonical public HTTPS origin (required for QR card URLs and email links) |
| `VAULT_ENCRYPTION_KEY` | 64-char hex master encryption key (optionally paired with `VAULT_ENCRYPTION_KEYS` / `VAULT_ENCRYPTION_KEY_ID` for rotation) |
| `AUTH_SESSION_SECRET` | 64+ char hex secret for signing sessions, card tokens, and recovery links |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Supabase project credentials (leave blank for SQLite Local Mode; never expose `SUPABASE_SERVICE_ROLE_KEY` or `VAULT_*` to clients) |
| `CRON_SECRET` | 64-char hex bearer secret protecting `/api/cron/checkins` |
| `ENABLE_DEMO_MODE` | Set to `false` in production (enforced server-side as well) |
| `EMAIL_PROVIDER`, `EMAIL_FROM`, `RESEND_API_KEY` / `SMTP_*` | Optional email delivery (falls back to labeled development simulator when omitted) |

### 3. Hourly Check-In Scheduler (`pg_cron` or Vercel Cron)

Leave [vercel.ts](vercel.ts) external-first by default, or set `CHECKIN_SCHEDULER=vercel` on supported Vercel plans. When using Supabase Cron (`pg_cron` + `pg_net`), store `checkin_url` (`https://<your-domain>/api/cron/checkins`) and `checkin_secret` (`Bearer $CRON_SECRET`) in Supabase Vault and register one hourly job:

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

---

## Security & Operational Architecture

- **Server-Side Encryption & Key Custody:** `VAULT_ENCRYPTION_KEY` stays strictly outside PostgreSQL/SQLite and client bundles. Historical keys can remain readable via `VAULT_ENCRYPTION_KEYS` while rotating writes with `npm run db:rotate-keys` and auditing restores with `npm run db:verify-recovery` (see [`docs/05-security-testing-and-conclusions.md`](docs/05-security-testing-and-conclusions.md#rotating-vault-keys)).
- **Post-Quantum Sealed Key Ring Status (Hold):** Experimental `ML-KEM-768` envelope wrapping (`npm run vault:pqc`, [`docs/sealed-vault.md`](docs/sealed-vault.md)) and offline dependency signature verification (`npm run vault:verify-dependencies`) remain on **security hold** in [`src/lib/security/vault-policy.ts`](src/lib/security/vault-policy.ts) and are blocked in production pending independent review (details in [`docs/pqc-security-review.md`](docs/pqc-security-review.md)).
- **Credential Hygiene:** Store asset references, masked account identifiers, policy numbers, and location instructions — never raw banking passwords, PINs, OTPs, or cryptocurrency seed phrases.
- **Role, MFA & Release Enforcement:** Email verification is required prior to invitation acceptance, emergency claims, evidence upload, or voting. TOTP MFA codes are single-use and disabling MFA requires both current password and fresh code. Emergency approvals lock voting into a waiting period cleanly, rejections close review only when remaining verifiers cannot reach quorum, and owner cancellation cannot race against grant release.
- **Trust Boundary Transparency:** The Next.js server decrypts authorized files to stream time-limited previews/downloads; revoking a grant stops all future access but cannot delete files already saved locally by a recipient.

---

## Repository Structure

```text
├── .github/workflows/     # CI verification (Ubuntu + Windows Chrome + Docker) & production smoke checks
├── docs/                  # Architecture, ER diagrams, security model, UI specs, and PQC review notes
├── public/brand/          # Crownstone SVG mark, wordmark, and WebP assets
├── scripts/               # Contrast audit, recovery verification, offline dependency & PQC rehearsal CLIs
├── src/
│   ├── app/               # App Router pages, role portals, and REST API route handlers
│   ├── components/        # UI primitives, shells, Trust Graph canvas, and accessibility controls
│   ├── i18n/              # Localized dictionaries (English, Telugu, Hindi)
│   ├── lib/
│   │   ├── db/            # Unified Repository interface + Supabase & node:sqlite adapters
│   │   ├── security/      # AES-256-GCM / HKDF, TOTP MFA, CSP, rate limiting, upload/malware checks
│   │   ├── services/      # Vault, check-ins, quorum engine, Trust Graph, legacy messages, QR cards
│   │   ├── storage/       # Private encrypted storage abstraction & quota reservation
│   │   └── validation/    # Zod request & schema validation
│   └── types/             # TypeScript domain & database definitions
├── supabase/migrations/   # Ordered PostgreSQL, RLS, storage, and RPC migrations (001–009)
└── tests/                 # Vitest unit/integration suites and Playwright E2E + accessibility specs
```

---

## Verification & Scripts

From a clean checkout with Node.js `>=24` (no `.env.local` required for tests/build):

| Command | What It Verifies |
| :--- | :--- |
| `npm run lint` | ESLint checks across repository source and tests |
| `npm run typecheck` | TypeScript strict compiler verification (`tsc --noEmit`) |
| `npm run test:coverage` | Vitest unit & integration suites (`src/lib` minimums: `65%` lines, `61%` statements, `57%` functions, `55%` branches) |
| `npm run check:contrast` | WCAG contrast invariants across light and dark Crownstone themes |
| `npm run build` | Contrast check (`prebuild`) + Next.js production Turbopack build |
| `npm run test:e2e` | Playwright Chromium E2E, `@axe-core/playwright` WCAG checks, and visual baseline suite (`127.0.0.1:3100`) |
| `bash verify-fixes.sh` | Static security remediation markers + targeted regression checks |
| `npm run db:seed-demo` | Seeds local SQLite demo estate & role accounts |

GitHub Actions ([`verify.yml`](.github/workflows/verify.yml)) runs linting, typechecking, coverage, production build, `npm audit --audit-level=high`, Windows Chrome E2E, and Docker Compose boot verification on pull requests and `main` pushes; [`production.yml`](.github/workflows/production.yml) smoke-checks `https://digital-estate-nu.vercel.app` after Vercel production deployments.

---

## Documentation Suite

- [01 — Project Overview & Requirements](docs/01-project-overview-and-requirements.md)
- [02 — System Architecture & Mermaid Diagrams](docs/02-architecture-and-diagrams.md)
- [03 — Database Design & ER Diagram](docs/03-database-design.md)
- [04 — Modules & Implementation Details](docs/04-modules-and-implementation.md)
- [05 — Security, Testing, Limitations & References](docs/05-security-testing-and-conclusions.md)
- [Deployment Recovery Runbook](docs/deployment-recovery.md) · [Sealed Vault Guide](docs/sealed-vault.md) · [PQC Security Review](docs/pqc-security-review.md)
- [Project Status Summary](PROJECT_STATUS.md)
