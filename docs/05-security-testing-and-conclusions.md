# DigitalEstate — Security Architecture, Testing, Limitations & References

## 1. Security Architecture

DigitalEstate integrates defense-in-depth protections across transport, API validation, authentication, file handling, cryptography, database access, and audit logging:

| Threat Category | Mitigation Implemented | Primary Source File(s) |
| :--- | :--- | :--- |
| **SQL Injection** | Parameterized SQL queries (`?` placeholders) in SQLite; Supabase PostgREST parameterized queries and typed PL/pgSQL RPCs | `src/lib/db/repository-local/`, `supabase/migrations/003_verification_engine.sql` |
| **XSS & Unsafe Previews** | Extension allowlist, magic-byte validation blocking `.html`/`.svg`/`.exe`, sandboxed preview headers (`Content-Security-Policy: sandbox; default-src 'none'`, `X-Content-Type-Options: nosniff`) | `src/lib/security/file-validation.ts`, `src/app/api/vault/files/[fileId]/route.ts` |
| **Broken Access Control & IDOR** | Server-side session & role guards on every protected route; per-asset grant checks; cross-beneficiary isolation | `src/lib/services/access-control.ts`, `supabase/migrations/002_storage_and_rls.sql` |
| **Brute-Force Attacks** | Sliding-window IP rate limiter (`checkRateLimit`) + 5-attempt / 15-minute account lockout + security alert notification | `src/lib/security/rate-limit.ts`, `src/lib/services/auth.ts` |
| **Duplicate / Self-Verification** | `UNIQUE(access_request_id, verifier_id)` constraint, transactional row locking (`BEGIN IMMEDIATE` / `FOR UPDATE`), explicit `requester_user_id === verifierUserId` rejection | `src/lib/db/repository-local/`, `supabase/migrations/003_verification_engine.sql` |
| **Key & Credential Leakage** | Master key (`VAULT_ENCRYPTION_KEY`) and session secret (`AUTH_SESSION_SECRET`) read strictly server-side; HKDF per-context subkeys; `scrypt` salted password hashes; `service_role` never imported client-side | `src/lib/security/crypto.ts`, `src/lib/supabase/server.ts` |
| **Audit Tampering** | Database triggers forbid `UPDATE` and `DELETE` on `audit_logs`; metadata sanitizer strips secrets/passwords | `supabase/migrations/001_schema.sql`, `src/lib/services/audit.ts` |

---

## 2. Testing Methodology & Verified Test Cases

Testing combines **Vitest** unit & workflow integration suites (`npm test`) and **Playwright** full-stack browser tests (`npm run test:e2e`), complemented by static verification (`tsc --noEmit`, `eslint`, and `next build`).

### Verified Test Matrix

| Test ID | Scenario Verified | Test File / Suite | Observed Outcome |
| :--- | :--- | :--- | :--- |
| **TC-01** | AES-256-GCM encryption with unique random IVs and HKDF wrong-context rejection | `tests/unit/security-and-crypto.test.ts` | Passed |
| **TC-02** | Legacy text encryption/decryption round-trip | `tests/unit/security-and-crypto.test.ts` | Passed |
| **TC-03** | `scrypt` password hashing & mismatch rejection | `tests/unit/security-and-crypto.test.ts` | Passed |
| **TC-04** | HMAC-SHA256 session cookie signing & tamper detection | `tests/unit/security-and-crypto.test.ts` | Passed |
| **TC-05** | RFC 6238 TOTP generation & code verification | `tests/unit/security-and-crypto.test.ts` | Passed |
| **TC-06** | File signature validation (blocks `.html` & spoofed `.pdf`; allows valid `%PDF-`) | `tests/unit/security-and-crypto.test.ts` | Passed |
| **TC-07** | Credential policy warning detection for seed phrases & ATM PINs | `tests/unit/security-and-crypto.test.ts` | Passed |
| **TC-08** | Sliding-window rate limiting enforcement | `tests/unit/security-and-crypto.test.ts` | Passed |
| **TC-09** | Full 17-step workflow: encryption on disk, invite accept/ownership check, cross-beneficiary block, missed check-in + grace expiration zero auto-release, owner cancel, private evidence isolation, anti-duplicate vote, 2-of-2 quorum + waiting period block + release, grant revocation, QR card revocation, append-only audit trigger | `tests/integration/workflow-engine.test.ts` | Passed |
| **TC-10** | Isolated demo seeding and clean reset without violating append-only `audit_logs` | `tests/integration/workflow-engine.test.ts` | Passed |
| **TC-11** | Browser E2E: landing/security pages, real user registration, new asset save, demo reset (HTTP 200), owner dashboard & Trust Graph, QR Emergency Card, unauthorized probe (403), missed check-in & grace simulation, Beneficiary 1 request -> Verifier 1 & 2 approvals -> waiting period release -> Beneficiary 1 unlocked / Beneficiary 2 isolated, Admin console, and 375px mobile navigation | `tests/e2e/full-workflow.spec.ts` | Verified in E2E suite |

### Test Suites Summary
- **Vitest (`tests/unit/`, `tests/integration/`):** Security primitives, CSP, rate limiting, environment validation, upload hardening, key rotation, notification delivery, dashboard overview, migrations, invitations, auth hardening, and full 17-step workflow simulation.
- **Playwright (`tests/e2e/`):** Accessibility audits (English, Telugu, Hindi, light/dark), account flows, admin login isolation, component interactions, motion, public states, vault ledger, visual screenshot baselines, and end-to-end estate workflows.
- **Static & Policy Verification:** `npm run lint`, `npm run typecheck`, `npm run check:contrast`, `npm run build`, and `bash verify-fixes.sh`.

---

## 3. Documented Limitations

1. **Server-Side Encryption Trust Model:** Files are encrypted and decrypted on the Next.js server so the platform can enforce conditional time-limited grants, file validation, and browser previews. Consequently, the server runtime and `VAULT_ENCRYPTION_KEY` environment configuration are trusted components; DigitalEstate is not a zero-knowledge client-only encryption system.
2. **Post-Download Revocation Boundary:** Once an authorized beneficiary downloads a decrypted file onto their personal device, revoking their `access_grant` immediately blocks future server downloads and previews, but cannot remotely delete copies already saved locally.
3. **Document Authenticity:** Uploaded supporting evidence (such as medical records or death certificates) is reviewed manually by appointed human Trusted Verifiers. DigitalEstate does not automatically verify government-issued documents because no official registry integration is connected.
4. **Legal Scope:** DigitalEstate does not constitute legal advice, a statutory will, or an automated transfer of legal title or banking custody.
5. **Security Testing Scope:** Automated unit, integration, and browser E2E checks validate application logic, but production deployment requires external penetration testing and managed environment hardening.

---

## 4. Future Enhancements

- Optional client-side envelope encryption (WebCrypto / Shamir secret sharing among verifiers) to reduce server trust assumptions.
- Hardware security key (WebAuthn / Passkey) authentication alongside TOTP MFA.
- Authorized e-notary or vital-records registry webhook adapters where legally supported.

---

## 5. Conclusion

DigitalEstate demonstrates a complete, database-backed, security-focused architecture for managing digital legacy awareness and conditional emergency disclosure. By combining AES-256-GCM encryption, strict per-asset beneficiary isolation, non-destructive Dead Man's Switch escalation, and transactional multi-person verification, the platform avoids the fragility of naive auto-release timers while keeping the experience intuitive for families.

---

## 6. References

1. National Institute of Standards and Technology (NIST), *SP 800-38D: Recommendation for Block Cipher Modes of Operation: Galois/Counter Mode (GCM) and GMAC*, https://csrc.nist.gov/publications/detail/sp/800-38d/final
2. Internet Engineering Task Force (IETF), *RFC 5869: HMAC-based Extract-and-Expand Key Derivation Function (HKDF)*, https://datatracker.ietf.org/doc/html/rfc5869
3. Internet Engineering Task Force (IETF), *RFC 6238: TOTP: Time-Based One-Time Password Algorithm*, https://datatracker.ietf.org/doc/html/rfc6238
4. Internet Engineering Task Force (IETF), *RFC 7914: The scrypt Password-Based Key Derivation Function*, https://datatracker.ietf.org/doc/html/rfc7914
5. OWASP Foundation, *OWASP Top 10 Web Application Security Risks & Application Security Verification Standard (ASVS)*, https://owasp.org/
6. Supabase Documentation, *Row Level Security, Auth SSR, and Storage Access Control*, https://supabase.com/docs
7. PostgreSQL Global Development Group, *PostgreSQL Documentation: Row Security Policies and Explicit Locking*, https://www.postgresql.org/docs/
8. Vercel / Next.js Documentation, *App Router, Route Handlers, and Proxy Middleware*, https://nextjs.org/docs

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

### Authentication abuse controls
Production uses persistent database counters. Only trust configured proxy hops. Registration intentionally identifies existing accounts to help users recover access. This permits limited account enumeration, mitigated by IP and email throttles. Login failures use a uniform message. A per-email ceiling of 10 requests per 15 minutes can still temporarily throttle a targeted user. Password failures no longer persist a global profile lock.

### Rotating vault keys

1. Back up the database, private object storage and keys together. Test restoration on a disposable copy. Pause writes for the migration.
2. Configure the server and maintenance shell with the same `VAULT_ENCRYPTION_KEYS` JSON object mapping each historical key ID to its original 64-character hexadecimal secret. Add the new key under a fresh ID and select it with `VAULT_ENCRYPTION_KEY_ID`. The original default ID was `v1-local-master`.
3. Set the maintenance shell's database and storage environment explicitly. SQLite uses `DIGITALESTATE_DB_PATH` and `DIGITALESTATE_STORAGE_PATH`. For Supabase supply the URL, anon key, service-role key and bucket settings. Run `npm run db:rotate-keys` from a development-dependency installation. The utility reads the process environment directly.
4. Run it again and verify zero records rotated. Open sample documents, verification evidence, legacy letters and attachments and confirm MFA on the migrated copy. Old objects remain in private storage for recovery. A failed run can leave an unreferenced encrypted object. Keep historical keys available for backups through their retention period. Rotation of a Supabase MFA secret requires a fresh MFA sign-in.

Asset descriptions, institution names and masked references use field-specific authenticated encryption. Existing plaintext remains readable and migrates on the next edit. SQL text searches cannot match encrypted values. Key rotation includes encrypted metadata.

Configure a trusted clamd endpoint through `CLAMAV_HOST` and `CLAMAV_PORT` (default 3310). When configured, the application rejects an upload if scanning fails. Without the service, uploads receive format checks only. The server logs a production warning on the first upload. DOCX archives have a 64 MiB expanded limit. Database deletion releases the quota before private-object cleanup.

Use the request ID from an unexpected API failure to correlate the response with the server log. Dynamic private resource routes validate UUIDs before querying the database.

Production QR codes and email links require a public HTTPS origin in `NEXT_PUBLIC_APP_URL`. On Vercel the project production hostname takes precedence when supplied.

Editing the check-in schedule preserves the current deadline, reminders and grace period. Confirming a check-in starts the next interval.

Registration creates the primary estate. Dashboard reads leave accounts without one empty. Migration 006 designates the earliest existing estate per owner as primary, using the estate ID to break timestamp ties. All other estates are preserved.

The beneficiary overview lists released letter titles. Opening a letter checks access again and decrypts its body on demand.

Local email verification links expire 24 hours after issue. Opening the link shows a confirmation button. Submitting it verifies the email address once.

Public emergency card reads share a per-IP rate limit across the QR page and API. Revoked and unknown links return the same missing-card result. Successful scans record the internal card ID and timestamp in the owner’s audit history.

## Legacy letter metadata

The database stores letter titles and sanitized attachment filenames as plaintext metadata for the owner’s list. The body and attachment contents are encrypted. Opening a letter or downloading its attachment requires authorization and an audit entry.
