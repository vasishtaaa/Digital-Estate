# DigitalEstate — Database Design & Entity Relationship Diagram

## 1. Normalization & Relational Architecture

DigitalEstate implements a normalized relational schema (3NF) across **20 core tables** defined in [`supabase/migrations/001_schema.sql`](../supabase/migrations/001_schema.sql), extended with scoped demo tables (`005_scoped_demo.sql`: `demo_estates`, `demo_records`), hardening & rate-limit infrastructure (`006_security_hardening.sql`: `rate_limits`, 4 `beneficiary_*_summary` views), and Phase 5 feature storage (`008_phase_five_features.sql`: `estate_feature_records` and extended `emergency_cards` visibility columns), protected by **Row-Level Security (RLS)** and private storage policies in [`supabase/migrations/002_storage_and_rls.sql`](../supabase/migrations/002_storage_and_rls.sql), and governed by atomic verification RPCs in [`supabase/migrations/003_verification_engine.sql`](../supabase/migrations/003_verification_engine.sql)–[`007_reuse_deleted_email.sql`](../supabase/migrations/007_reuse_deleted_email.sql).

For zero-config local evaluation without external cloud credentials, [`src/lib/db/sqlite-schema.ts`](../src/lib/db/sqlite-schema.ts) mirrors the relational schema in Node.js `node:sqlite` with `PRAGMA foreign_keys = ON`, `UNIQUE` constraints, `CHECK` constraints, and append-only database triggers on `audit_logs`.

### Core Tables Inventory
1. `profiles` — User identity, platform role (`user`/`admin`), account status (`active`/`suspended`/`locked`), email verification, and MFA metadata.
2. `estates` — Digital estate container per owner, status lifecycle, and encrypted storage quota tracking.
3. `assets` — Categorized asset metadata across 11 domain categories (never stores raw banking passwords/PINs/seed phrases).
4. `asset_files` — Encrypted blob references (`storage_bucket`, `storage_path`, `encryption_iv`, `encryption_auth_tag`, `encryption_key_id`, `sha256_checksum`, `preview_safe`).
5. `beneficiaries` — Nominated beneficiary relationships and acceptance states (`invited`/`accepted`/`declined`/`revoked`).
6. `trusted_verifiers` — Independent verification committee appointees (`invited`/`accepted`/`declined`/`revoked`).
7. `invitations` — Cryptographically hashed (`HMAC-SHA256`) role invitation tokens with expiration timestamps.
8. `asset_permissions` — Granular per-asset permissions (`view`, `download`, `view_and_download`) with unique `(asset_id, beneficiary_id)` constraint.
9. `checkin_settings` — Dead Man's Switch intervals (`7`, `15`, `30`, `60`, `90`, `custom`), grace period days, required quorum approvals (default `2`), and waiting period hours.
10. `checkin_history` — Chronological record of check-in confirmations, missed deadlines, grace expirations, and verification triggers.
11. `access_requests` — Emergency claims (`submitted` through `access_granted` / `cancelled` / `rejected`) with snapshotted quorum/waiting-period requirements.
12. `request_assets` — Normalized join table linking each emergency request to specific assigned assets.
13. `verification_votes` — Verifier votes (`approve`/`reject`/`request_more_evidence`) constrained by `UNIQUE(access_request_id, verifier_id)`.
14. `verification_evidence` — Private AES-256-GCM encrypted supporting documentation uploaded for verifier review.
15. `access_grants` — Time-limited release grants (`expires_at`, `revoked_at`) unlocked only after quorum + waiting period completion.
16. `notifications` — In-app alerts and email delivery / development simulator records.
17. `audit_logs` — Append-only security trail protected by `BEFORE UPDATE` and `BEFORE DELETE` database triggers.
18. `legacy_messages` — AES-256-GCM encrypted personal letters and optional encrypted attachments conditionally linked to beneficiaries.
19. `emergency_cards` — Revocable random-token public emergency contact card configuration.
20. `misuse_reports` — Misuse and abuse incident queue reviewed by System Administrators.

---

## 2. Complete Entity Relationship Diagram (Mermaid)

```mermaid
erDiagram
  PROFILES ||--o{ ESTATES : "owns"
  ESTATES ||--o{ ASSETS : "contains"
  ASSETS ||--o{ ASSET_FILES : "encrypts"
  ESTATES ||--o{ BENEFICIARIES : "nominates"
  ESTATES ||--o{ TRUSTED_VERIFIERS : "appoints"
  ESTATES ||--o{ INVITATIONS : "issues"
  ASSETS ||--o{ ASSET_PERMISSIONS : "restricts"
  BENEFICIARIES ||--o{ ASSET_PERMISSIONS : "receives"
  ESTATES ||--|| CHECKIN_SETTINGS : "configures"
  ESTATES ||--o{ CHECKIN_HISTORY : "records"
  ESTATES ||--o{ ACCESS_REQUESTS : "governs"
  BENEFICIARIES ||--o{ ACCESS_REQUESTS : "submits"
  ACCESS_REQUESTS ||--o{ REQUEST_ASSETS : "targets"
  ASSETS ||--o{ REQUEST_ASSETS : "included_in"
  ACCESS_REQUESTS ||--o{ VERIFICATION_VOTES : "collects"
  TRUSTED_VERIFIERS ||--o{ VERIFICATION_VOTES : "casts"
  ACCESS_REQUESTS ||--o{ VERIFICATION_EVIDENCE : "attaches"
  ACCESS_REQUESTS ||--o{ ACCESS_GRANTS : "issues"
  BENEFICIARIES ||--o{ ACCESS_GRANTS : "unlocks"
  ASSETS ||--o{ ACCESS_GRANTS : "releases"
  PROFILES ||--o{ NOTIFICATIONS : "receives"
  ESTATES ||--o{ AUDIT_LOGS : "logs"
  ESTATES ||--o{ LEGACY_MESSAGES : "seals"
  BENEFICIARIES ||--o{ LEGACY_MESSAGES : "receives"
  ESTATES ||--|| EMERGENCY_CARDS : "publishes"
  PROFILES ||--o{ MISUSE_REPORTS : "files"
```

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
