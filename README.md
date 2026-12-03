# DigitalEstate

**Protect what matters. Preserve what remains.**

DigitalEstate is a full-stack secure digital legacy and conditional asset management platform built with **Next.js (App Router)**, **React**, **TypeScript**, **Tailwind CSS**, **Node.js Cryptography (`AES-256-GCM`)**, and **Supabase (PostgreSQL + Auth + RLS + Private Storage)** with a zero-config **Local Evaluation Mode** (`node:sqlite`).

> **Important Scope Notice:** DigitalEstate facilitates authorized information sharing and organizational readiness for families. It is **not** a legally binding will and does **not** automatically transfer legal ownership of assets.

---

## Key Capabilities

- **AES-256-GCM Encrypted Digital Vault:** Upload documents across 11 asset categories with extension/MIME/magic-byte validation, unique per-item IVs, HKDF-SHA256 derived keys, and sandboxed previews.
- **Granular Beneficiary Isolation:** Assign per-asset `view`, `download`, or `view_and_download` rules. Beneficiaries can never view or request another beneficiary's assets.
- **Dead Man's Switch (Safety Check-ins):** Configurable `7`, `15`, `30`, `60`, `90`, or custom intervals. Missed check-ins escalate to *Verification Required* after the grace period and **never automatically release documents**.
- **Multi-Person Verification Engine:** Transactional quorum approvals (default 2 independent verifiers), private encrypted supporting evidence, anti-self-approval, anti-duplicate voting, owner cancellation, and configurable waiting periods before time-limited release.
- **Interactive DigitalEstate Trust Graph:** Permission-scoped `@xyflow/react` node graph mapping owners, assets, beneficiaries, verifiers, and active requests.
- **Estate Readiness Score (0–100):** Transparent rule-based breakdown across assets, beneficiaries, verifiers, check-ins, and account security.
- **Personal Legacy Messages & QR Emergency Card:** Encrypted conditional letters and revocable random-token public emergency contact cards.
- **Append-Only Audit Logs:** Trigger-protected activity trail across all security and access actions.
- **University Demonstration Control Panel (`/demo`):** Isolated 5-minute interactive evaluation environment (disabled in production).

---

## Quick Start (Local Evaluation Mode — Zero External Keys Required)

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env.local` (already generated for local dev if present) and set strong random 64-character hex secrets for `VAULT_ENCRYPTION_KEY` and `AUTH_SESSION_SECRET`:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

3. **Run the development server:**
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`.

4. **Launch the 5-Minute University Demonstration:**
   Visit `http://localhost:3000/demo` to initialize the isolated fictional Vance Family estate, switch between Owner, Beneficiary 1, Beneficiary 2, Verifier 1, Verifier 2, and System Administrator personas, run an unauthorized access probe, simulate Dead Man's Switch transitions, and inspect append-only audit logs.

---

## Connecting Supabase Cloud (Production / PostgreSQL + RLS + Private Storage)

1. Create a free Supabase project at https://supabase.com.
2. Execute the three SQL migration files in order inside the Supabase SQL Editor:
   - `supabase/migrations/001_schema.sql` (20 normalized tables, constraints, triggers)
   - `supabase/migrations/002_storage_and_rls.sql` (private buckets & Row-Level Security)
   - `supabase/migrations/003_verification_engine.sql` (atomic verification RPCs)
3. Populate `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` in `.env.local` (or Vercel Environment Variables).
4. Set `ENABLE_DEMO_MODE=false` and `NEXT_PUBLIC_ENABLE_DEMO_MODE=false` before deploying to production.

---

## Scripts & Verification Commands

```bash
npm run dev         # Start Next.js development server
npm run typecheck   # Run TypeScript compiler verification
npm run lint        # Run ESLint checks
npm test            # Run Vitest unit & integration suite
npm run test:e2e    # Run Playwright end-to-end browser tests
npm run build       # Build production bundle
```

---

## Documentation Suite

- [01 — Project Overview & Requirements](docs/01-project-overview-and-requirements.md)
- [02 — Architecture & Mermaid Diagrams](docs/02-architecture-and-diagrams.md)
- [03 — Database Design & ER Diagram](docs/03-database-design.md)
- [04 — Modules & Implementation Details](docs/04-modules-and-implementation.md)
- [05 — Security, Testing, Limitations & References](docs/05-security-testing-and-conclusions.md)
