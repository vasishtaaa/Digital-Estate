export type PlatformRole = "user" | "admin";
export type AccountStatus = "active" | "suspended" | "locked";
export type EstateStatus =
  | "active"
  | "checkin_overdue"
  | "verification_required"
  | "access_released"
  | "locked";

export type AssetCategory =
  | "bank_account"
  | "insurance_policy"
  | "investment"
  | "property_document"
  | "loan_liability"
  | "business_document"
  | "digital_recovery"
  | "personal_document"
  | "legal_document"
  | "personal_message"
  | "other";

export const ASSET_CATEGORY_LABELS: Record<AssetCategory, string> = {
  bank_account: "Bank Account References",
  insurance_policy: "Insurance Policies",
  investment: "Investments",
  property_document: "Property Documents",
  loan_liability: "Loans & Liabilities",
  business_document: "Business Documents",
  digital_recovery: "Digital Recovery Instructions",
  personal_document: "Personal Documents",
  legal_document: "Legal Documents",
  personal_message: "Personal Messages",
  other: "Other Assets",
};

export type SensitivityLevel = "standard" | "high" | "critical";
export type PermissionLevel = "view" | "download" | "view_and_download";
export type RelationshipStatus = "invited" | "accepted" | "declined" | "revoked";
export type InvitationStatus = "pending" | "accepted" | "declined" | "expired" | "revoked";
export type CheckinPreset = "7" | "15" | "30" | "60" | "90" | "custom";
export type CheckinStatus =
  | "active"
  | "paused"
  | "overdue"
  | "grace_expired"
  | "verification_triggered";

export type AccessRequestReason =
  | "deceased"
  | "incapacitated"
  | "medical_emergency"
  | "other";

export type AccessRequestStatus =
  | "submitted"
  | "awaiting_verification"
  | "under_review"
  | "additional_evidence_required"
  | "approved"
  | "rejected"
  | "access_granted"
  | "cancelled"
  | "expired"
  | "revoked";

export type VerificationDecision = "approve" | "reject" | "request_more_evidence";
export type EvidenceDocumentType =
  | "death_certificate"
  | "medical_record"
  | "legal_affidavit"
  | "other";

export type AccessGrantStatus = "active" | "revoked" | "expired";
export type NotificationType =
  | "password_reset"
  | "email_verification"
  | "upcoming_checkin"
  | "missed_checkin"
  | "beneficiary_invitation"
  | "verifier_invitation"
  | "emergency_access_request"
  | "verification_approval"
  | "verification_rejection"
  | "access_granted"
  | "permission_changed"
  | "suspicious_activity";

export type LegacyMessageStatus = "draft" | "sealed" | "released" | "revoked";

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  preferred_name: string | null;
  phone: string | null;
  platform_role: PlatformRole;
  account_status: AccountStatus;
  email_verified: boolean;
  mfa_enabled: boolean;
  mfa_secret_encrypted?: string | null;
  mfa_pending_secret_encrypted?: string | null;
  mfa_last_used_step?: number | null;
  is_demo_account: boolean;
  failed_login_attempts: number;
  locked_until: string | null;
  created_at: string;
  updated_at: string;
}

export interface Estate {
  id: string;
  owner_id: string;
  name: string;
  description: string;
  status: EstateStatus;
  storage_quota_bytes: number;
  storage_used_bytes: number;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
}

export interface Asset {
  id: string;
  estate_id: string;
  owner_id: string;
  name: string;
  category: AssetCategory;
  description: string;
  institution_name: string;
  masked_reference: string;
  estimated_value: number | null;
  currency: string;
  access_conditions: string;
  sensitivity_level: SensitivityLevel;
  is_essential: boolean;
  created_at: string;
  updated_at: string;
}

export interface AssetFile {
  id: string;
  asset_id: string;
  estate_id: string;
  uploaded_by: string;
  original_filename: string;
  sanitized_filename: string;
  mime_type: string;
  file_extension: string;
  file_size_bytes: number;
  sha256_checksum: string;
  storage_bucket: string;
  storage_path: string;
  encryption_alg: string;
  encryption_iv: string;
  encryption_auth_tag: string;
  encryption_key_id: string;
  preview_safe: boolean;
  created_at: string;
  updated_at: string;
}

export interface Beneficiary {
  id: string;
  estate_id: string;
  owner_id: string;
  user_id: string | null;
  full_name: string;
  email: string;
  relationship: string;
  status: RelationshipStatus;
  invited_at: string;
  accepted_at: string | null;
  revoked_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface TrustedVerifier {
  id: string;
  estate_id: string;
  owner_id: string;
  user_id: string | null;
  full_name: string;
  email: string;
  relationship: string;
  status: RelationshipStatus;
  invited_at: string;
  accepted_at: string | null;
  revoked_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Invitation {
  id: string;
  estate_id: string;
  invited_by: string;
  invitee_email: string;
  invitee_name: string;
  role_type: "beneficiary" | "verifier";
  target_record_id: string;
  token_hash: string;
  status: InvitationStatus;
  expires_at: string;
  responded_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AssetPermission {
  id: string;
  estate_id: string;
  asset_id: string;
  beneficiary_id: string;
  permission_level: PermissionLevel;
  granted_by: string;
  revoked_at: string | null;
  created_at: string;
  updated_at: string;
}

export type CheckinConfiguration = Pick<CheckinSettings, "estate_id" | "owner_id" | "interval_days" |
  "interval_preset" | "grace_period_days" | "required_verifier_approvals" | "waiting_period_hours"> &
  { status?: "active" | "paused" };

export interface CheckinSettings {
  id: string;
  estate_id: string;
  owner_id: string;
  interval_days: number;
  interval_preset: CheckinPreset;
  grace_period_days: number;
  required_verifier_approvals: number;
  waiting_period_hours: number;
  next_checkin_due_at: string;
  last_checkin_at: string | null;
  grace_expires_at: string | null;
  reminder_sent_count: number;
  last_reminder_at?: string | null;
  status: CheckinStatus;
  created_at: string;
  updated_at: string;
}

export interface CheckinHistoryItem {
  id: string;
  estate_id: string;
  owner_id: string;
  action:
    | "configured"
    | "confirmed"
    | "reminder_sent"
    | "missed"
    | "grace_expired"
    | "verification_triggered"
    | "demo_simulated";
  notes: string;
  performed_by: string | null;
  created_at: string;
}

export interface AccessRequest {
  id: string;
  estate_id: string;
  beneficiary_id: string;
  requester_user_id: string;
  reason: AccessRequestReason;
  explanation: string;
  status: AccessRequestStatus;
  required_approvals_snapshot: number;
  waiting_period_hours_snapshot: number;
  approved_at: string | null;
  waiting_period_ends_at: string | null;
  access_granted_at: string | null;
  cancelled_by_owner_at: string | null;
  cancellation_reason: string | null;
  submitted_at: string;
  created_at: string;
  updated_at: string;
}

export interface VerificationVote {
  id: string;
  access_request_id: string;
  estate_id: string;
  verifier_id: string;
  verifier_user_id: string;
  decision: VerificationDecision;
  comment: string;
  voted_at: string;
  created_at: string;
}

export interface VerificationEvidence {
  id: string;
  access_request_id: string;
  estate_id: string;
  uploaded_by: string;
  document_type: EvidenceDocumentType;
  description: string;
  original_filename: string;
  mime_type: string;
  file_size_bytes: number;
  sha256_checksum: string;
  storage_bucket: string;
  storage_path: string;
  encryption_iv: string;
  encryption_auth_tag: string;
  encryption_key_id: string;
  created_at: string;
}

export interface AccessGrant {
  id: string;
  access_request_id: string;
  estate_id: string;
  beneficiary_id: string;
  asset_id: string;
  permission_level: PermissionLevel;
  status: AccessGrantStatus;
  granted_at: string;
  expires_at: string;
  revoked_at: string | null;
  revoked_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface NotificationItem {
  id: string;
  user_id: string;
  estate_id: string | null;
  type: NotificationType;
  title: string;
  message: string;
  action_url: string | null;
  delivery_channel: "in_app" | "email_provider" | "dev_simulator" | "email_failed";
  delivery_error?: string | null;
  retry_count?: number;
  last_retry_at?: string | null;
  email_subject: string | null;
  email_preview: string | null;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

export interface AuditLogEntry {
  integrity?: "verified" | "invalid" | "unsigned" | "unavailable";
  id: string;
  estate_id: string | null;
  actor_id: string | null;
  actor_email: string;
  actor_role: string;
  action: string;
  resource_type: string;
  resource_id: string;
  status: "success" | "denied" | "error";
  metadata_json: Record<string, unknown>;
  ip_address: string | null;
  created_at: string;
}

export interface LegacyMessage {
  id: string;
  estate_id: string;
  owner_id: string;
  beneficiary_id: string;
  title: string;
  encrypted_body: string;
  body_iv: string;
  body_auth_tag: string;
  body_key_id: string;
  release_condition: "upon_emergency_grant" | "upon_incapacity_or_death";
  status: LegacyMessageStatus;
  attachment_filename: string | null;
  attachment_mime_type: string | null;
  attachment_size_bytes: number | null;
  attachment_storage_path: string | null;
  attachment_iv: string | null;
  attachment_auth_tag: string | null;
  attachment_key_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface EmergencyContact {
  name: string;
  phone: string;
}

export interface EmergencyCard {
  id: string;
  estate_id: string;
  owner_id: string;
  public_token: string;
  preferred_name: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  blood_group: string;
  medical_notes: string;
  emergency_contacts: EmergencyContact[];
  general_instructions: string;
  show_blood_group: boolean;
  show_allergies: boolean;
  show_emergency_contacts: boolean;
  is_active: boolean;
  revoked_at: string | null;
  last_rotated_at: string;
  created_at: string;
  updated_at: string;
}

export type EstateFeatureRecordType =
  | "nominee"
  | "subscription"
  | "claim_progress"
  | "delegation"
  | "annual_review";

export interface EstateFeatureRecord {
  id: string;
  estate_id: string;
  owner_id: string;
  record_type: EstateFeatureRecordType;
  record_key: string;
  payload: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface MisuseReport {
  id: string;
  estate_id: string | null;
  reported_by: string;
  target_user_id: string | null;
  category:
    | "fraudulent_request"
    | "unauthorized_access"
    | "harassment"
    | "policy_violation"
    | "other";
  details: string;
  status: "open" | "investigating" | "resolved" | "dismissed";
  admin_notes: string;
  resolved_by: string | null;
  created_at: string;
  updated_at: string;
}
