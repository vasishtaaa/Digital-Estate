# DigitalEstate — Project Overview, Problem Analysis & Requirements

## 1. Abstract

**DigitalEstate** (*Protect what matters. Preserve what remains.*) is a full-stack secure digital legacy and conditional asset management platform designed to bridge the gap between everyday private storage and verified family emergency access. Individuals maintain critical records—such as insurance binders, bank account references, property deeds, business contracts, and personal letters—yet families often lack structured awareness or authorized retrieval mechanisms when an owner passes away or becomes incapacitated.

DigitalEstate solves this challenge through:
- An **AES-256-GCM encrypted Digital Vault** backed by private storage buckets and HKDF-SHA256 derived subkeys;
- **Granular per-asset beneficiary permissions** enforcing strict isolation between beneficiaries;
- A **periodic Dead Man's Switch safety check-in workflow** that triggers verification rather than premature file release;
- A **transactional Multi-Person Verification Engine** requiring independent quorum approvals, supporting evidence review, and an owner-cancellable waiting period; and
- An **interactive DigitalEstate Trust Graph**, **Estate Readiness Score**, **Encrypted Legacy Messages**, **Append-Only Audit Logs**, and **revocable QR Emergency Information Cards**.

DigitalEstate facilitates authorized information sharing for organizational continuity and does not automatically transfer legal ownership of assets or replace a legally binding will.

---

## 2. Introduction

Modern households rely heavily on digital records, online financial portals, and cloud-hosted documents. However, traditional cloud storage and password managers prioritize either continuous live sharing (which compromises privacy while the owner is healthy) or single-account isolation (which leaves dependents locked out during medical emergencies). DigitalEstate introduces a structured conditional-release lifecycle that protects owner confidentiality during normal life while providing families and trusted advisors a verifiable, auditable path to authorized records during verified emergencies.

---

## 3. Problem Statement

1. **Fragmented Asset Discovery:** Family members frequently do not know which insurance policies, investment accounts, liabilities, or property records exist or which institutions hold them.
2. **Unsafe Credential Sharing:** Sharing raw passwords, PINs, or recovery phrases undermines personal security and violates financial terms of service.
3. **Lack of Conditional Access Controls:** Ordinary file drives lack multi-person quorum approvals, time-limited grants, waiting periods, and owner-cancellation safeguards.
4. **Fraud & Premature Disclosure Risks:** Automated "inactive account" triggers that release files solely after a missed email reminder risk exposing private records during travel, illness recovery, or technical outages.

---

## 4. Existing System vs. Proposed System

| Dimension | Existing Systems (Cloud Drives / Paper Folders) | Proposed System (DigitalEstate) |
| :--- | :--- | :--- |
| **Access Model** | Binary all-or-nothing sharing or locked single-user access | Per-asset View / Download / View & Download conditional grants |
| **Inactivity Handling** | None, or automatic release after inactivity timer | Dead Man's Switch moves to *Verification Required* — **never auto-releases** |
| **Verification** | Ad-hoc emails or informal family requests | Multi-person independent verifier quorum + private evidence + waiting period |
| **Cross-Beneficiary Isolation** | Shared folders expose all files to everyone invited | Strict asset-level RBAC and RLS isolation per beneficiary |
| **Auditability** | Basic file-sync history | Append-only database audit log protected against updates/deletions |
| **Emergency Readiness** | No visibility into gaps | Transparent 0–100 Estate Readiness Score & interactive Trust Graph |

---

## 5. Project Objectives

1. Organize important digital asset references and documents securely across 11 structured categories.
2. Encrypt sensitive uploaded documents and personal legacy letters using authenticated encryption (`AES-256-GCM`) with unique random nonces.
3. Enforce least-privilege beneficiary isolation so each beneficiary accesses only assets explicitly assigned and released to them.
4. Implement a Dead Man's Switch that monitors owner check-ins and safely escalates missed deadlines into multi-person verification.
5. Prevent fraudulent or premature inheritance claims via multi-verifier quorum voting, self-approval blocks, duplicate vote prevention, waiting periods, and owner cancellation.
6. Maintain verifiable transparency using append-only audit logs and an interactive permission Trust Graph.
7. Deliver an accessible, clear interface usable by non-technical family members alongside an isolated university evaluation sandbox.

---

## 6. Scope

- **In Scope:** Encrypted document storage and safe preview/download, institutional asset references, beneficiary/verifier invitations, granular permissions, Dead Man's Switch scheduling, emergency access request & evidence workflows, multi-person verification transactions, Trust Graph visualization, readiness scoring, encrypted legacy messages, QR emergency contact cards, notifications/dev email simulator, admin operational oversight, and isolated demonstration mode.
- **Out of Scope:** Legal will drafting, automated probate adjudication, government vital-record API authentication without official credentials, storage of unrestricted banking passwords/OTPs/crypto seed phrases, and automatic legal transfer of property title or bank ownership.

---

## 7. Functional Requirements

- **FR-01 Authentication & Security:** Registration, login, email verification, password recovery, TOTP MFA enrollment/verification, active session management, and secure logout.
- **FR-02 Digital Vault:** Create, edit, search, filter, sort, preview (safe types), download, and delete assets across 11 categories with encrypted file attachments and quota tracking.
- **FR-03 Beneficiary & Verifier Management:** Email invitation tokens, acceptance/decline/revocation, per-asset permission assignment, and verifier quorum configuration (default 2 approvals).
- **FR-04 Dead Man's Switch:** Configurable check-in presets (`7`, `15`, `30`, `60`, `90`, `custom`), authenticated check-in confirmation, missed check-in reminders, grace period expiration triggering verification only.
- **FR-05 Emergency Access & Verification Engine:** Request submission for assigned assets only, private encrypted evidence upload, independent verifier voting (`approve`, `reject`, `request_more_evidence`), anti-self-approval, anti-duplicate voting, waiting period enforcement, owner cancellation, and time-limited access grant creation/revocation.
- **FR-06 Trust Graph & Readiness Score:** Scoped interactive node-link graph and transparent 100-point readiness calculator.
- **FR-07 Legacy Messages & Emergency Card:** Encrypted conditional personal letters and revocable public QR emergency contact cards.
- **FR-08 Notifications, Audit Logs & Admin:** In-app notifications + dev email simulator, immutable append-only audit logs, and admin user/misuse oversight without decrypted vault access.

---

## 8. Non-Functional Requirements

- **Security:** Server-side RBAC on every API route, SQLite/PostgreSQL parameterized queries, file signature validation, sandboxed preview CSP headers, sliding-window rate limiting, and zero secret exposure in client bundles or logs.
- **Reliability & Concurrency:** Transactional database locking (`BEGIN IMMEDIATE` in SQLite; `FOR UPDATE` RPCs in PostgreSQL) preventing race conditions during concurrent verification votes.
- **Usability & Responsiveness:** Clean dual-theme Crownstone palette (`#FAF7EF` / `#FFFEFA` / `#795013` light and `#000000` / `#141311` / `#EDCB8A` dark) with theme toggle, clear loading/empty/error states, and mobile-responsive drawer navigation.
- **Maintainability & Portability:** Modular TypeScript services and dual-adapter repository supporting zero-config Local Evaluation Mode and Supabase Cloud PostgreSQL + Private Storage.

---

## 9. Hardware & Software Requirements

### Hardware Requirements (Development & Evaluation)
- **Processor:** Dual-core x86_64 or ARM64 CPU (Quad-core recommended)
- **Memory:** 8 GB RAM minimum (16 GB recommended for Next.js builds and Playwright)
- **Storage:** 2 GB free disk space for dependencies, encrypted blob storage, and browser binaries

### Software Requirements
- **Runtime:** Node.js `v24.20.0` (with built-in `node:sqlite` and `node:crypto`)
- **Framework:** Next.js `16.4.6` (App Router), React `19.3.1`, TypeScript `5.x`
- **Styling & Visualization:** Tailwind CSS `4.3.5`, Lucide React, Framer Motion, Recharts, `@xyflow/react`
- **Validation & Auth/DB:** Zod `4.6.7`, `@supabase/supabase-js`, `@supabase/ssr`, `qrcode`
- **Testing:** Vitest `5.1.2`, Playwright `1.65.1`
- **Target Deployment:** Vercel (App & Server APIs) + Supabase (PostgreSQL, Auth, RLS, Private Storage)
