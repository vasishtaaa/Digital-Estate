import { decryptMetadata, metadataFields } from "../security/asset-metadata";
import type {
  AccessGrant,
  AccessRequest,
  Asset,
  AssetFile,
  AssetPermission,
  AuditLogEntry,
  Beneficiary,
  CheckinHistoryItem,
  CheckinSettings,
  EmergencyCard,
  EstateFeatureRecord,
  Estate,
  Invitation,
  LegacyMessage,
  MisuseReport,
  NotificationItem,
  Profile,
  TrustedVerifier,
  VerificationEvidence,
  VerificationVote,
} from "@/types/database";

type Row = Record<string, unknown>;

const toBool = (v: unknown): boolean => v === true || v === 1 || v === "1";
const toStr = (v: unknown, fallback = ""): string =>
  typeof v === "string" ? v : v == null ? fallback : String(v);
const toNullableStr = (v: unknown): string | null =>
  v == null ? null : String(v);
const toNum = (v: unknown, fallback = 0): number =>
  typeof v === "number" ? v : v == null ? fallback : Number(v);

export function mapProfile(row: Row): Profile {
  return {
    id: toStr(row.id),
    email: toStr(row.email),
    full_name: toStr(row.full_name),
    preferred_name: toNullableStr(row.preferred_name),
    phone: toNullableStr(row.phone),
    platform_role: (row.platform_role as Profile["platform_role"]) || "user",
    account_status: (row.account_status as Profile["account_status"]) || "active",
    email_verified: toBool(row.email_verified),
    mfa_enabled: toBool(row.mfa_enabled),
    mfa_secret_encrypted: toNullableStr(row.mfa_secret_encrypted),
    mfa_pending_secret_encrypted: toNullableStr(row.mfa_pending_secret_encrypted),
    mfa_last_used_step: row.mfa_last_used_step == null ? null : toNum(row.mfa_last_used_step),
    is_demo_account: toBool(row.is_demo_account),
    failed_login_attempts: toNum(row.failed_login_attempts),
    locked_until: toNullableStr(row.locked_until),
    created_at: toStr(row.created_at),
    updated_at: toStr(row.updated_at),
  };
}

export function mapEstate(row: Row): Estate {
  return {
    id: toStr(row.id),
    owner_id: toStr(row.owner_id),
    name: toStr(row.name),
    description: toStr(row.description),
    status: (row.status as Estate["status"]) || "active",
    storage_quota_bytes: toNum(row.storage_quota_bytes, 104857600),
    storage_used_bytes: toNum(row.storage_used_bytes, 0),
    is_demo: toBool(row.is_demo),
    created_at: toStr(row.created_at),
    updated_at: toStr(row.updated_at),
  };
}

export function mapAsset(row: Row): Asset {
  const fields = { description: toStr(row.description), institution_name: toStr(row.institution_name), masked_reference: toStr(row.masked_reference) };
  if (toBool(row.metadata_encrypted)) {
    for (const field of metadataFields) {
      fields[field] = decryptMetadata(toStr(row.estate_id), toStr(row.id), field, fields[field]);
    }
  }
  return {
    id: toStr(row.id),
    estate_id: toStr(row.estate_id),
    owner_id: toStr(row.owner_id),
    name: toStr(row.name),
    category: row.category as Asset["category"],
    ...fields,
    estimated_value: row.estimated_value == null ? null : Number(row.estimated_value),
    currency: toStr(row.currency, "USD"),
    access_conditions: toStr(row.access_conditions),
    sensitivity_level: (row.sensitivity_level as Asset["sensitivity_level"]) || "high",
    is_essential: toBool(row.is_essential),
    created_at: toStr(row.created_at),
    updated_at: toStr(row.updated_at),
  };
}

export function mapAssetFile(row: Row): AssetFile {
  return {
    id: toStr(row.id),
    asset_id: toStr(row.asset_id),
    estate_id: toStr(row.estate_id),
    uploaded_by: toStr(row.uploaded_by),
    original_filename: toStr(row.original_filename),
    sanitized_filename: toStr(row.sanitized_filename),
    mime_type: toStr(row.mime_type),
    file_extension: toStr(row.file_extension),
    file_size_bytes: toNum(row.file_size_bytes),
    sha256_checksum: toStr(row.sha256_checksum),
    storage_bucket: toStr(row.storage_bucket),
    storage_path: toStr(row.storage_path),
    encryption_alg: toStr(row.encryption_alg, "aes-256-gcm"),
    encryption_iv: toStr(row.encryption_iv),
    encryption_auth_tag: toStr(row.encryption_auth_tag),
    encryption_key_id: toStr(row.encryption_key_id),
    preview_safe: toBool(row.preview_safe),
    created_at: toStr(row.created_at),
    updated_at: toStr(row.updated_at),
  };
}

export function mapBeneficiary(row: Row): Beneficiary {
  return {
    id: toStr(row.id),
    estate_id: toStr(row.estate_id),
    owner_id: toStr(row.owner_id),
    user_id: toNullableStr(row.user_id),
    full_name: toStr(row.full_name),
    email: toStr(row.email),
    relationship: toStr(row.relationship),
    status: row.status as Beneficiary["status"],
    invited_at: toStr(row.invited_at),
    accepted_at: toNullableStr(row.accepted_at),
    revoked_at: toNullableStr(row.revoked_at),
    created_at: toStr(row.created_at),
    updated_at: toStr(row.updated_at),
  };
}

export function mapVerifier(row: Row): TrustedVerifier {
  return {
    id: toStr(row.id),
    estate_id: toStr(row.estate_id),
    owner_id: toStr(row.owner_id),
    user_id: toNullableStr(row.user_id),
    full_name: toStr(row.full_name),
    email: toStr(row.email),
    relationship: toStr(row.relationship),
    status: row.status as TrustedVerifier["status"],
    invited_at: toStr(row.invited_at),
    accepted_at: toNullableStr(row.accepted_at),
    revoked_at: toNullableStr(row.revoked_at),
    created_at: toStr(row.created_at),
    updated_at: toStr(row.updated_at),
  };
}

export function mapInvitation(row: Row): Invitation {
  return {
    id: toStr(row.id),
    estate_id: toStr(row.estate_id),
    invited_by: toStr(row.invited_by),
    invitee_email: toStr(row.invitee_email),
    invitee_name: toStr(row.invitee_name),
    role_type: row.role_type as Invitation["role_type"],
    target_record_id: toStr(row.target_record_id),
    token_hash: toStr(row.token_hash),
    status: row.status as Invitation["status"],
    expires_at: toStr(row.expires_at),
    responded_at: toNullableStr(row.responded_at),
    created_at: toStr(row.created_at),
    updated_at: toStr(row.updated_at),
  };
}

export function mapAssetPermission(row: Row): AssetPermission {
  return {
    id: toStr(row.id),
    estate_id: toStr(row.estate_id),
    asset_id: toStr(row.asset_id),
    beneficiary_id: toStr(row.beneficiary_id),
    permission_level: row.permission_level as AssetPermission["permission_level"],
    granted_by: toStr(row.granted_by),
    revoked_at: toNullableStr(row.revoked_at),
    created_at: toStr(row.created_at),
    updated_at: toStr(row.updated_at),
  };
}

export function mapCheckinSettings(row: Row): CheckinSettings {
  return {
    id: toStr(row.id),
    estate_id: toStr(row.estate_id),
    owner_id: toStr(row.owner_id),
    interval_days: toNum(row.interval_days, 30),
    interval_preset: row.interval_preset as CheckinSettings["interval_preset"],
    grace_period_days: toNum(row.grace_period_days, 7),
    required_verifier_approvals: toNum(row.required_verifier_approvals, 2),
    waiting_period_hours: toNum(row.waiting_period_hours, 48),
    next_checkin_due_at: toStr(row.next_checkin_due_at),
    last_checkin_at: toNullableStr(row.last_checkin_at),
    grace_expires_at: toNullableStr(row.grace_expires_at),
    last_reminder_at: toNullableStr(row.last_reminder_at),
    reminder_sent_count: toNum(row.reminder_sent_count, 0),
    status: row.status as CheckinSettings["status"],
    created_at: toStr(row.created_at),
    updated_at: toStr(row.updated_at),
  };
}

export function mapCheckinHistory(row: Row): CheckinHistoryItem {
  return {
    id: toStr(row.id),
    estate_id: toStr(row.estate_id),
    owner_id: toStr(row.owner_id),
    action: row.action as CheckinHistoryItem["action"],
    notes: toStr(row.notes),
    performed_by: toNullableStr(row.performed_by),
    created_at: toStr(row.created_at),
  };
}

export function mapAccessRequest(row: Row): AccessRequest {
  return {
    id: toStr(row.id),
    estate_id: toStr(row.estate_id),
    beneficiary_id: toStr(row.beneficiary_id),
    requester_user_id: toStr(row.requester_user_id),
    reason: row.reason as AccessRequest["reason"],
    explanation: toStr(row.explanation),
    status: row.status as AccessRequest["status"],
    required_approvals_snapshot: toNum(row.required_approvals_snapshot, 2),
    waiting_period_hours_snapshot: toNum(row.waiting_period_hours_snapshot, 48),
    approved_at: toNullableStr(row.approved_at),
    waiting_period_ends_at: toNullableStr(row.waiting_period_ends_at),
    access_granted_at: toNullableStr(row.access_granted_at),
    cancelled_by_owner_at: toNullableStr(row.cancelled_by_owner_at),
    cancellation_reason: toNullableStr(row.cancellation_reason),
    submitted_at: toStr(row.submitted_at),
    created_at: toStr(row.created_at),
    updated_at: toStr(row.updated_at),
  };
}

export function mapVerificationVote(row: Row): VerificationVote {
  return {
    id: toStr(row.id),
    access_request_id: toStr(row.access_request_id),
    estate_id: toStr(row.estate_id),
    verifier_id: toStr(row.verifier_id),
    verifier_user_id: toStr(row.verifier_user_id),
    decision: row.decision as VerificationVote["decision"],
    comment: toStr(row.comment),
    voted_at: toStr(row.voted_at),
    created_at: toStr(row.created_at),
  };
}

export function mapVerificationEvidence(row: Row): VerificationEvidence {
  return {
    id: toStr(row.id),
    access_request_id: toStr(row.access_request_id),
    estate_id: toStr(row.estate_id),
    uploaded_by: toStr(row.uploaded_by),
    document_type: row.document_type as VerificationEvidence["document_type"],
    description: toStr(row.description),
    original_filename: toStr(row.original_filename),
    mime_type: toStr(row.mime_type),
    file_size_bytes: toNum(row.file_size_bytes),
    sha256_checksum: toStr(row.sha256_checksum),
    storage_bucket: toStr(row.storage_bucket),
    storage_path: toStr(row.storage_path),
    encryption_iv: toStr(row.encryption_iv),
    encryption_auth_tag: toStr(row.encryption_auth_tag),
    encryption_key_id: toStr(row.encryption_key_id),
    created_at: toStr(row.created_at),
  };
}

export function mapAccessGrant(row: Row): AccessGrant {
  return {
    id: toStr(row.id),
    access_request_id: toStr(row.access_request_id),
    estate_id: toStr(row.estate_id),
    beneficiary_id: toStr(row.beneficiary_id),
    asset_id: toStr(row.asset_id),
    permission_level: row.permission_level as AccessGrant["permission_level"],
    status: row.status as AccessGrant["status"],
    granted_at: toStr(row.granted_at),
    expires_at: toStr(row.expires_at),
    revoked_at: toNullableStr(row.revoked_at),
    revoked_by: toNullableStr(row.revoked_by),
    created_at: toStr(row.created_at),
    updated_at: toStr(row.updated_at),
  };
}

export function mapNotification(row: Row): NotificationItem {
  return {
    id: toStr(row.id),
    user_id: toStr(row.user_id),
    estate_id: toNullableStr(row.estate_id),
    type: row.type as NotificationItem["type"],
    title: toStr(row.title),
    message: toStr(row.message),
    action_url: toNullableStr(row.action_url),
    delivery_channel:
      (row.delivery_channel as NotificationItem["delivery_channel"]) || "in_app",
    email_subject: toNullableStr(row.email_subject),
    email_preview: toNullableStr(row.email_preview),
    delivery_error: toNullableStr(row.delivery_error),
    retry_count: toNum(row.retry_count, 0),
    last_retry_at: toNullableStr(row.last_retry_at),
    is_read: toBool(row.is_read),
    read_at: toNullableStr(row.read_at),
    created_at: toStr(row.created_at),
  };
}

export function mapAuditLog(row: Row): AuditLogEntry {
  let metadata: Record<string, unknown> = {};
  if (typeof row.metadata_json === "string") {
    try {
      metadata = JSON.parse(row.metadata_json) as Record<string, unknown>;
    } catch {
      metadata = {};
    }
  } else if (row.metadata_json && typeof row.metadata_json === "object") {
    metadata = row.metadata_json as Record<string, unknown>;
  }
  return {
    id: toStr(row.id),
    estate_id: toNullableStr(row.estate_id),
    actor_id: toNullableStr(row.actor_id),
    actor_email: toStr(row.actor_email, "system"),
    actor_role: toStr(row.actor_role, "system"),
    action: toStr(row.action),
    resource_type: toStr(row.resource_type),
    resource_id: toStr(row.resource_id),
    status: row.status as AuditLogEntry["status"],
    metadata_json: metadata,
    ip_address: toNullableStr(row.ip_address),
    created_at: toStr(row.created_at),
  };
}

export function mapLegacyMessage(row: Row): LegacyMessage {
  return {
    id: toStr(row.id),
    estate_id: toStr(row.estate_id),
    owner_id: toStr(row.owner_id),
    beneficiary_id: toStr(row.beneficiary_id),
    title: toStr(row.title),
    encrypted_body: toStr(row.encrypted_body),
    body_iv: toStr(row.body_iv),
    body_auth_tag: toStr(row.body_auth_tag),
    body_key_id: toStr(row.body_key_id),
    release_condition: row.release_condition as LegacyMessage["release_condition"],
    status: row.status as LegacyMessage["status"],
    attachment_filename: toNullableStr(row.attachment_filename),
    attachment_mime_type: toNullableStr(row.attachment_mime_type),
    attachment_size_bytes:
      row.attachment_size_bytes == null ? null : Number(row.attachment_size_bytes),
    attachment_storage_path: toNullableStr(row.attachment_storage_path),
    attachment_iv: toNullableStr(row.attachment_iv),
    attachment_auth_tag: toNullableStr(row.attachment_auth_tag),
    attachment_key_id: toNullableStr(row.attachment_key_id),
    created_at: toStr(row.created_at),
    updated_at: toStr(row.updated_at),
  };
}

export function mapEmergencyCard(row: Row): EmergencyCard {
  const rawContacts =
    row.emergency_contacts_json ?? row.emergency_contacts ?? [];
  const parsedContacts =
    typeof rawContacts === "string" ? JSON.parse(rawContacts) : rawContacts;
  const contacts = Array.isArray(parsedContacts)
    ? parsedContacts
        .filter(
          (contact): contact is { name: string; phone: string } =>
            !!contact &&
            typeof contact === "object" &&
            "name" in contact &&
            typeof contact.name === "string" &&
            "phone" in contact &&
            typeof contact.phone === "string"
        )
        .map(({ name, phone }) => ({ name, phone }))
    : [];
  return {
    id: toStr(row.id),
    estate_id: toStr(row.estate_id),
    owner_id: toStr(row.owner_id),
    public_token: toStr(row.public_token),
    preferred_name: toStr(row.preferred_name),
    emergency_contact_name: toStr(row.emergency_contact_name),
    emergency_contact_phone: toStr(row.emergency_contact_phone),
    blood_group: toStr(row.blood_group),
    medical_notes: toStr(row.medical_notes),
    emergency_contacts: contacts.length
      ? contacts
      : row.emergency_contact_name
        ? [{ name: toStr(row.emergency_contact_name), phone: toStr(row.emergency_contact_phone) }]
        : [],
    general_instructions: toStr(row.general_instructions),
    show_blood_group: toBool(row.show_blood_group),
    show_allergies: toBool(row.show_allergies),
    show_emergency_contacts: toBool(row.show_emergency_contacts),
    is_active: toBool(row.is_active),
    revoked_at: toNullableStr(row.revoked_at),
    last_rotated_at: toStr(row.last_rotated_at),
    created_at: toStr(row.created_at),
    updated_at: toStr(row.updated_at),
  };
}

export function mapEstateFeatureRecord(row: Row): EstateFeatureRecord {
  const rawPayload = row.payload_json ?? row.payload ?? {};
  const payload = typeof rawPayload === "string" ? JSON.parse(rawPayload) : rawPayload;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new Error("Saved estate feature record contains invalid payload data.");
  }
  return {
    id: toStr(row.id),
    estate_id: toStr(row.estate_id),
    owner_id: toStr(row.owner_id),
    record_type: row.record_type as EstateFeatureRecord["record_type"],
    record_key: toStr(row.record_key),
    payload: payload as Record<string, unknown>,
    created_at: toStr(row.created_at),
    updated_at: toStr(row.updated_at),
  };
}

export function mapMisuseReport(row: Row): MisuseReport {
  return {
    id: toStr(row.id),
    estate_id: toNullableStr(row.estate_id),
    reported_by: toStr(row.reported_by),
    target_user_id: toNullableStr(row.target_user_id),
    category: row.category as MisuseReport["category"],
    details: toStr(row.details),
    status: row.status as MisuseReport["status"],
    admin_notes: toStr(row.admin_notes),
    resolved_by: toNullableStr(row.resolved_by),
    created_at: toStr(row.created_at),
    updated_at: toStr(row.updated_at),
  };
}
