# DigitalEstate — System Architecture & Technical Diagrams

## 1. High-Level System Architecture

```mermaid
flowchart TB
  subgraph Client["Browser Client (Next.js App Router + React 19)"]
    UI["Owner / Beneficiary / Verifier / Admin UI"]
    TG["Interactive Trust Graph (@xyflow/react)"]
    DEMO["Isolated Demo Control Panel (Non-Prod Only)"]
  end

  subgraph Server["Next.js Server Boundary (API Routes + Proxy)"]
    PROXY["proxy.ts (Route Protection & Session Refresh)"]
    VAL["Zod Validation + Rate Limiter + File Magic-Byte Guard"]
    AUTHZ["RBAC & Asset Isolation Guards"]
    ENGINE["Check-in & Multi-Person Verification Engine"]
    CRYPTO["AES-256-GCM + HKDF-SHA256 + scrypt + TOTP"]
  end

  subgraph Data["Persistence & Storage Layer (Dual Adapter)"]
    PG["Supabase PostgreSQL (20 Core + 3 Add-on Tables, 4 Views, RLS & RPCs) OR Local node:sqlite"]
    STORAGE["Private Storage Buckets (vault-files, evidence-files, legacy-attachments)"]
    AUDIT["Append-Only audit_logs (Trigger-Protected)"]
  end

  UI --> PROXY --> VAL --> AUTHZ --> ENGINE
  TG --> AUTHZ
  DEMO --> ENGINE
  ENGINE --> CRYPTO
  CRYPTO --> STORAGE
  ENGINE --> PG
  AUTHZ --> AUDIT
```

---

## 2. Use Case Diagram

```mermaid
flowchart LR
  Owner(["Estate Owner"])
  Ben(["Beneficiary"])
  Ver(["Trusted Verifier"])
  Admin(["System Administrator"])
  FirstResp(["First Responder"])

  UC1["Manage Encrypted Vault & Legacy Letters"]
  UC2["Nominate Beneficiaries & Assign Permissions"]
  UC3["Appoint Verifiers & Configure Dead Man's Switch"]
  UC4["Confirm Periodic Safety Check-in"]
  UC5["Cancel Fraudulent Request / Revoke Grant"]
  UC6["Accept Role & Submit Emergency Request + Evidence"]
  UC7["Access Strictly Released Authorized Assets"]
  UC8["Review Evidence & Cast Verification Vote"]
  UC9["Monitor System Health, Accounts & Misuse Queue"]
  UC10["Scan Revocable QR Emergency Info Card"]

  Owner --> UC1
  Owner --> UC2
  Owner --> UC3
  Owner --> UC4
  Owner --> UC5
  Ben --> UC6
  Ben --> UC7
  Ver --> UC8
  Admin --> UC9
  FirstResp --> UC10
```

---

## 3. Data Flow Diagrams (DFD)

### Level 0 Context Diagram

```mermaid
flowchart LR
  Owner["Estate Owner"] -->|"Assets, Encrypted Files, Policies, Check-ins"| DE(("DigitalEstate Platform"))
  DE -->|"Reminders, Alerts, Audit Logs, Trust Graph"| Owner
  Ben["Beneficiary"] -->|"Invitations, Emergency Claim + Evidence"| DE
  DE -->|"Authorized Released Assets Only"| Ben
  Ver["Trusted Verifier"] -->|"Independent Vote + Comment"| DE
  DE -->|"Redacted Request + Private Evidence"| Ver
  Admin["System Admin"] -->|"Account & Misuse Actions"| DE
  DE -->|"Operational Stats & Audit Events"| Admin
```

### Level 1 Core Conditional Release Data Flow

```mermaid
flowchart TD
  D1[("1.0 Vault Ingestion")] -->|"Ciphertext + IV + AuthTag"| S1[("Private Encrypted Storage")]
  D1 -->|"Asset Metadata"| T1[("assets / asset_files")]
  D2[("2.0 Role & Permission Manager")] -->|"Assignments"| T2[("beneficiaries / asset_permissions")]
  D3[("3.0 Dead Man's Switch")] -->|"Missed + Grace Expired"| N1["Notify Owner & Verifiers (Zero Auto-Release)"]
  D4[("4.0 Emergency Request Gate")] -->|"Verify Accepted Beneficiary & Assigned Assets"| T3[("access_requests / verification_evidence")]
  D5[("5.0 Verification Quorum Engine")] -->|"Atomic Vote Check + Waiting Period"| T4[("verification_votes / access_grants")]
  T4 -->|"Active Unexpired Grant"| D6[("6.0 Authorized Decryption Stream")]
  S1 --> D6
  D6 -->|"Sandboxed Preview / Download"| BenOut["Authorized Beneficiary"]
```

---

## 4. Domain Class Diagram

```mermaid
classDiagram
  class Profile {
    +string id
    +string email
    +string full_name
    +PlatformRole platform_role
    +AccountStatus account_status
    +boolean mfa_enabled
  }
  class Estate {
    +string id
    +string owner_id
    +string name
    +EstateStatus status
    +number storage_used_bytes
  }
  class Asset {
    +string id
    +string estate_id
    +AssetCategory category
    +string masked_reference
    +SensitivityLevel sensitivity_level
  }
  class AssetFile {
    +string id
    +string asset_id
    +string storage_path
    +string encryption_iv
    +string encryption_auth_tag
    +boolean preview_safe
  }
  class Beneficiary {
    +string id
    +string estate_id
    +string email
    +RelationshipStatus status
  }
  class TrustedVerifier {
    +string id
    +string estate_id
    +string email
    +RelationshipStatus status
  }
  class AccessRequest {
    +string id
    +string estate_id
    +string beneficiary_id
    +AccessRequestStatus status
    +string waiting_period_ends_at
  }
  class VerificationVote {
    +string id
    +string access_request_id
    +string verifier_id
    +VerificationDecision decision
  }
  class AccessGrant {
    +string id
    +string beneficiary_id
    +string asset_id
    +PermissionLevel permission_level
    +string expires_at
  }

  Profile "1" --> "*" Estate : owns
  Estate "1" --> "*" Asset : contains
  Asset "1" --> "*" AssetFile : encrypts
  Estate "1" --> "*" Beneficiary : nominates
  Estate "1" --> "*" TrustedVerifier : appoints
  Estate "1" --> "*" AccessRequest : governs
  AccessRequest "1" --> "*" VerificationVote : collects
  AccessRequest "1" --> "*" AccessGrant : issues
```

---

## 5. Sequence Diagrams

### 5.1 Encrypted Document Upload Sequence

```mermaid
sequenceDiagram
  actor Owner
  participant API as POST /api/vault/assets/[id]/files
  participant Val as Magic-Byte & Size Validator
  participant Crypto as AES-256-GCM + HKDF
  participant Storage as Private Bucket / Disk Store
  participant DB as Relational DB + audit_logs

  Owner->>API: Multipart file upload
  API->>API: Verify session + requireEstateOwner()
  API->>Val: Check extension, MIME, magic bytes, 20MB limit
  Val-->>API: ValidatedUpload
  API->>Crypto: Derive HKDF subkey + generate 12-byte IV + encryptBuffer()
  Crypto-->>API: Ciphertext + IV + AuthTag + SHA-256
  API->>Storage: putEncryptedBlob(bucket, storagePath, ciphertext)
  API->>DB: Insert asset_files metadata + update storage_used_bytes + append audit_log
  API-->>Owner: 201 Created (metadata only)
```

### 5.2 Multi-Person Verification & Release Sequence

```mermaid
sequenceDiagram
  actor Ben as Beneficiary
  actor Owner as Estate Owner
  actor V1 as Verifier 1
  actor V2 as Verifier 2
  participant Engine as Verification Engine (DB Transaction)

  Ben->>Engine: Submit Emergency Request + Private Evidence
  Engine-->>Owner: Immediate alert (can cancel anytime before release)
  Engine-->>V1: Notification to review evidence
  Engine-->>V2: Notification to review evidence
  V1->>Engine: Cast Vote (approve)
  Engine-->>Ben: Status = under_review (1/2 approvals; assets still locked)
  V2->>Engine: Cast Vote (approve)
  Engine->>Engine: Quorum met (2/2) -> status = approved, start waiting period
  Note over Engine: Owner may still cancel during waiting period
  Ben->>Engine: Finalize Release after waiting_period_ends_at
  Engine->>Engine: Re-verify non-cancelled + active permissions -> insert access_grants
  Engine-->>Ben: Status = access_granted (assigned assets unlocked; others stay encrypted)
```

---

## 6. Activity Diagram — Dead Man's Switch & Emergency State Machine

```mermaid
stateDiagram-v2
  [*] --> Active
  Active --> Active : Owner confirms check-in
  Active --> Overdue : Check-in deadline missed (reminders sent)
  Overdue --> Active : Owner confirms within grace period
  Overdue --> VerificationRequired : Grace period expires (NO files released)
  VerificationRequired --> AwaitingVerification : Beneficiary submits emergency request
  AwaitingVerification --> UnderReview : First verifier votes
  UnderReview --> Cancelled : Owner cancels unauthorized request
  UnderReview --> Rejected : Verifier rejects claim
  UnderReview --> Approved : Quorum approvals reached (waiting period starts)
  Approved --> Cancelled : Owner cancels during waiting period
  Approved --> AccessGranted : Waiting period expires -> grants issued
  AccessGranted --> Revoked : Owner revokes access grant
```
