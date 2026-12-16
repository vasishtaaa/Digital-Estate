export const NOTIFICATION_DDL = `CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  estate_id TEXT REFERENCES estates(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  action_url TEXT,
  delivery_channel TEXT NOT NULL DEFAULT 'in_app' CHECK (delivery_channel IN ('in_app', 'email_provider', 'dev_simulator', 'email_failed')),
  email_subject TEXT,
  email_preview TEXT,
  delivery_error TEXT,
  retry_count INTEGER NOT NULL DEFAULT 0,
  last_retry_at TEXT,
  is_read INTEGER NOT NULL DEFAULT 0 CHECK (is_read IN (0, 1)),
  read_at TEXT,
  created_at TEXT NOT NULL
);`;

export const SQLITE_DDL = `
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS profiles (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  preferred_name TEXT,
  phone TEXT,
  platform_role TEXT NOT NULL DEFAULT 'user' CHECK (platform_role IN ('user', 'admin')),
  account_status TEXT NOT NULL DEFAULT 'active' CHECK (account_status IN ('active', 'suspended', 'locked')),
  email_verified INTEGER NOT NULL DEFAULT 0 CHECK (email_verified IN (0, 1)),
  mfa_enabled INTEGER NOT NULL DEFAULT 0 CHECK (mfa_enabled IN (0, 1)),
  mfa_secret_encrypted TEXT,
  mfa_pending_secret_encrypted TEXT,
  mfa_last_used_step INTEGER,
  is_demo_account INTEGER NOT NULL DEFAULT 0 CHECK (is_demo_account IN (0, 1)),
  failed_login_attempts INTEGER NOT NULL DEFAULT 0 CHECK (failed_login_attempts >= 0),
  locked_until TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS local_auth_credentials (
  user_id TEXT PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  email_verification_token_hash TEXT,
  email_verification_expires_at TEXT,
  reset_token_hash TEXT,
  reset_token_expires_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS local_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  last_seen_at TEXT,
  user_agent TEXT NOT NULL DEFAULT '',
  ip_address TEXT NOT NULL DEFAULT '',
  mfa_verified INTEGER NOT NULL DEFAULT 1 CHECK (mfa_verified IN (0, 1)),
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_local_sessions_user_id ON local_sessions(user_id);

CREATE TABLE IF NOT EXISTS estates (
  is_primary INTEGER NOT NULL DEFAULT 0 CHECK(is_primary IN (0,1)),
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'checkin_overdue', 'verification_required', 'access_released', 'locked')),
  storage_quota_bytes INTEGER NOT NULL DEFAULT 104857600 CHECK (storage_quota_bytes > 0),
  storage_used_bytes INTEGER NOT NULL DEFAULT 0 CHECK (storage_used_bytes >= 0),
  is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_estates_owner_id ON estates(owner_id);

CREATE TABLE IF NOT EXISTS assets (
  id TEXT PRIMARY KEY,
  estate_id TEXT NOT NULL REFERENCES estates(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (
    category IN (
      'bank_account', 'insurance_policy', 'investment', 'property_document',
      'loan_liability', 'business_document', 'digital_recovery',
      'personal_document', 'legal_document', 'personal_message', 'other'
    )
  ),
  description TEXT NOT NULL DEFAULT '',
  institution_name TEXT NOT NULL DEFAULT '',
  metadata_encrypted INTEGER NOT NULL DEFAULT 0 CHECK (metadata_encrypted IN (0,1)),
  masked_reference TEXT NOT NULL DEFAULT '',
  estimated_value REAL CHECK (estimated_value IS NULL OR estimated_value >= 0),
  currency TEXT NOT NULL DEFAULT 'USD',
  access_conditions TEXT NOT NULL DEFAULT 'Release only after multi-person verification and waiting period completion',
  sensitivity_level TEXT NOT NULL DEFAULT 'high' CHECK (sensitivity_level IN ('standard', 'high', 'critical')),
  is_essential INTEGER NOT NULL DEFAULT 1 CHECK (is_essential IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_assets_estate_id ON assets(estate_id);

CREATE TABLE IF NOT EXISTS asset_files (
  id TEXT PRIMARY KEY,
  asset_id TEXT NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  estate_id TEXT NOT NULL REFERENCES estates(id) ON DELETE CASCADE,
  uploaded_by TEXT NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  original_filename TEXT NOT NULL,
  sanitized_filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_extension TEXT NOT NULL,
  file_size_bytes INTEGER NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 20971520),
  sha256_checksum TEXT NOT NULL,
  storage_bucket TEXT NOT NULL,
  storage_path TEXT NOT NULL UNIQUE,
  encryption_alg TEXT NOT NULL DEFAULT 'aes-256-gcm',
  encryption_iv TEXT NOT NULL,
  encryption_auth_tag TEXT NOT NULL,
  encryption_key_id TEXT NOT NULL,
  preview_safe INTEGER NOT NULL DEFAULT 0 CHECK (preview_safe IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_asset_files_asset_id ON asset_files(asset_id);

CREATE TABLE IF NOT EXISTS beneficiaries (
  id TEXT PRIMARY KEY,
  estate_id TEXT NOT NULL REFERENCES estates(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES profiles(id) ON DELETE SET NULL,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  relationship TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'invited' CHECK (status IN ('invited', 'accepted', 'declined', 'revoked')),
  invited_at TEXT NOT NULL,
  accepted_at TEXT,
  revoked_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (estate_id, email)
);

CREATE INDEX IF NOT EXISTS idx_beneficiaries_user_id ON beneficiaries(user_id);

CREATE TABLE IF NOT EXISTS trusted_verifiers (
  id TEXT PRIMARY KEY,
  estate_id TEXT NOT NULL REFERENCES estates(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES profiles(id) ON DELETE SET NULL,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  relationship TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'invited' CHECK (status IN ('invited', 'accepted', 'declined', 'revoked')),
  invited_at TEXT NOT NULL,
  accepted_at TEXT,
  revoked_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (estate_id, email)
);

CREATE INDEX IF NOT EXISTS idx_trusted_verifiers_user_id ON trusted_verifiers(user_id);

CREATE TABLE IF NOT EXISTS invitations (
  id TEXT PRIMARY KEY,
  estate_id TEXT NOT NULL REFERENCES estates(id) ON DELETE CASCADE,
  invited_by TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  invitee_email TEXT NOT NULL,
  invitee_name TEXT NOT NULL,
  role_type TEXT NOT NULL CHECK (role_type IN ('beneficiary', 'verifier')),
  target_record_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'expired', 'revoked')),
  expires_at TEXT NOT NULL,
  responded_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS asset_permissions (
  id TEXT PRIMARY KEY,
  estate_id TEXT NOT NULL REFERENCES estates(id) ON DELETE CASCADE,
  asset_id TEXT NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  beneficiary_id TEXT NOT NULL REFERENCES beneficiaries(id) ON DELETE CASCADE,
  permission_level TEXT NOT NULL CHECK (permission_level IN ('view', 'download', 'view_and_download')),
  granted_by TEXT NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  revoked_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (asset_id, beneficiary_id)
);

CREATE TABLE IF NOT EXISTS checkin_settings (
  id TEXT PRIMARY KEY,
  estate_id TEXT NOT NULL UNIQUE REFERENCES estates(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  interval_days INTEGER NOT NULL DEFAULT 30 CHECK (interval_days >= 1 AND interval_days <= 365),
  interval_preset TEXT NOT NULL DEFAULT '30' CHECK (interval_preset IN ('7', '15', '30', '60', '90', 'custom')),
  grace_period_days INTEGER NOT NULL DEFAULT 7 CHECK (grace_period_days >= 1 AND grace_period_days <= 60),
  required_verifier_approvals INTEGER NOT NULL DEFAULT 2 CHECK (required_verifier_approvals >= 1 AND required_verifier_approvals <= 10),
  waiting_period_hours INTEGER NOT NULL DEFAULT 48 CHECK (waiting_period_hours >= 0 AND waiting_period_hours <= 720),
  next_checkin_due_at TEXT NOT NULL,
  last_checkin_at TEXT,
  grace_expires_at TEXT,
  last_reminder_at TEXT,
  reminder_sent_count INTEGER NOT NULL DEFAULT 0 CHECK (reminder_sent_count >= 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'overdue', 'grace_expired', 'verification_triggered')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS checkin_history (
  id TEXT PRIMARY KEY,
  estate_id TEXT NOT NULL REFERENCES estates(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  action TEXT NOT NULL CHECK (action IN ('configured', 'confirmed', 'reminder_sent', 'missed', 'grace_expired', 'verification_triggered', 'demo_simulated')),
  notes TEXT NOT NULL DEFAULT '',
  performed_by TEXT REFERENCES profiles(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS access_requests (
  id TEXT PRIMARY KEY,
  estate_id TEXT NOT NULL REFERENCES estates(id) ON DELETE CASCADE,
  beneficiary_id TEXT NOT NULL REFERENCES beneficiaries(id) ON DELETE CASCADE,
  requester_user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  reason TEXT NOT NULL CHECK (reason IN ('deceased', 'incapacitated', 'medical_emergency', 'other')),
  explanation TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (
    status IN (
      'submitted', 'awaiting_verification', 'under_review',
      'additional_evidence_required', 'approved', 'rejected',
      'access_granted', 'cancelled', 'expired', 'revoked'
    )
  ),
  required_approvals_snapshot INTEGER NOT NULL DEFAULT 2 CHECK (required_approvals_snapshot >= 1),
  waiting_period_hours_snapshot INTEGER NOT NULL DEFAULT 48 CHECK (waiting_period_hours_snapshot >= 0),
  approved_at TEXT,
  waiting_period_ends_at TEXT,
  access_granted_at TEXT,
  cancelled_by_owner_at TEXT,
  cancellation_reason TEXT,
  submitted_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS request_assets (
  id TEXT PRIMARY KEY,
  access_request_id TEXT NOT NULL REFERENCES access_requests(id) ON DELETE CASCADE,
  asset_id TEXT NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  UNIQUE (access_request_id, asset_id)
);

CREATE TABLE IF NOT EXISTS verification_votes (
  id TEXT PRIMARY KEY,
  access_request_id TEXT NOT NULL REFERENCES access_requests(id) ON DELETE CASCADE,
  estate_id TEXT NOT NULL REFERENCES estates(id) ON DELETE CASCADE,
  verifier_id TEXT NOT NULL REFERENCES trusted_verifiers(id) ON DELETE CASCADE,
  verifier_user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  decision TEXT NOT NULL CHECK (decision IN ('approve', 'reject', 'request_more_evidence')),
  comment TEXT NOT NULL,
  voted_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (access_request_id, verifier_id)
);

CREATE TABLE IF NOT EXISTS verification_evidence (
  id TEXT PRIMARY KEY,
  access_request_id TEXT NOT NULL REFERENCES access_requests(id) ON DELETE CASCADE,
  estate_id TEXT NOT NULL REFERENCES estates(id) ON DELETE CASCADE,
  uploaded_by TEXT NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  document_type TEXT NOT NULL CHECK (document_type IN ('death_certificate', 'medical_record', 'legal_affidavit', 'other')),
  description TEXT NOT NULL DEFAULT '',
  original_filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size_bytes INTEGER NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 20971520),
  sha256_checksum TEXT NOT NULL,
  storage_bucket TEXT NOT NULL,
  storage_path TEXT NOT NULL UNIQUE,
  encryption_iv TEXT NOT NULL,
  encryption_auth_tag TEXT NOT NULL,
  encryption_key_id TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS access_grants (
  id TEXT PRIMARY KEY,
  access_request_id TEXT NOT NULL REFERENCES access_requests(id) ON DELETE CASCADE,
  estate_id TEXT NOT NULL REFERENCES estates(id) ON DELETE CASCADE,
  beneficiary_id TEXT NOT NULL REFERENCES beneficiaries(id) ON DELETE CASCADE,
  asset_id TEXT NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  permission_level TEXT NOT NULL CHECK (permission_level IN ('view', 'download', 'view_and_download')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked', 'expired')),
  granted_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  revoked_by TEXT REFERENCES profiles(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (access_request_id, beneficiary_id, asset_id)
);

${NOTIFICATION_DDL}

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  estate_id TEXT,
  actor_id TEXT,
  actor_email TEXT NOT NULL DEFAULT 'system',
  actor_role TEXT NOT NULL DEFAULT 'system',
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('success', 'denied', 'error')),
  metadata_json TEXT NOT NULL DEFAULT '{}',
  ip_address TEXT,
  created_at TEXT NOT NULL
);

CREATE TRIGGER IF NOT EXISTS trg_audit_logs_no_update
BEFORE UPDATE ON audit_logs
BEGIN
  SELECT RAISE(ABORT, 'audit_logs is append-only; UPDATE is forbidden');
END;

CREATE TRIGGER IF NOT EXISTS trg_audit_logs_no_delete
BEFORE DELETE ON audit_logs
BEGIN
  SELECT RAISE(ABORT, 'audit_logs is append-only; DELETE is forbidden');
END;

CREATE TABLE IF NOT EXISTS legacy_messages (
  id TEXT PRIMARY KEY,
  estate_id TEXT NOT NULL REFERENCES estates(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  beneficiary_id TEXT NOT NULL REFERENCES beneficiaries(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  encrypted_body TEXT NOT NULL,
  body_iv TEXT NOT NULL,
  body_auth_tag TEXT NOT NULL,
  body_key_id TEXT NOT NULL,
  release_condition TEXT NOT NULL DEFAULT 'upon_emergency_grant' CHECK (release_condition IN ('upon_emergency_grant', 'upon_incapacity_or_death')),
  status TEXT NOT NULL DEFAULT 'sealed' CHECK (status IN ('draft', 'sealed', 'released', 'revoked')),
  attachment_filename TEXT,
  attachment_mime_type TEXT,
  attachment_size_bytes INTEGER,
  attachment_storage_path TEXT,
  attachment_iv TEXT,
  attachment_auth_tag TEXT,
  attachment_key_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS emergency_cards (
  id TEXT PRIMARY KEY,
  estate_id TEXT NOT NULL UNIQUE REFERENCES estates(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  public_token TEXT NOT NULL UNIQUE,
  preferred_name TEXT NOT NULL,
  emergency_contact_name TEXT NOT NULL,
  emergency_contact_phone TEXT NOT NULL,
  blood_group TEXT NOT NULL DEFAULT '',
  medical_notes TEXT NOT NULL DEFAULT '',
  emergency_contacts_json TEXT NOT NULL DEFAULT '[]',
  general_instructions TEXT NOT NULL DEFAULT '',
  show_blood_group INTEGER NOT NULL DEFAULT 0 CHECK (show_blood_group IN (0, 1)),
  show_allergies INTEGER NOT NULL DEFAULT 0 CHECK (show_allergies IN (0, 1)),
  show_emergency_contacts INTEGER NOT NULL DEFAULT 0 CHECK (show_emergency_contacts IN (0, 1)),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  revoked_at TEXT,
  last_rotated_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS estate_feature_records (
  id TEXT PRIMARY KEY,
  estate_id TEXT NOT NULL REFERENCES estates(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  record_type TEXT NOT NULL,
  record_key TEXT NOT NULL,
  payload_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (estate_id, record_type, record_key)
);

CREATE INDEX IF NOT EXISTS idx_estate_feature_records_lookup
  ON estate_feature_records(record_type, record_key);

CREATE TABLE IF NOT EXISTS misuse_reports (
  id TEXT PRIMARY KEY,
  estate_id TEXT REFERENCES estates(id) ON DELETE SET NULL,
  reported_by TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  target_user_id TEXT REFERENCES profiles(id) ON DELETE SET NULL,
  category TEXT NOT NULL CHECK (category IN ('fraudulent_request', 'unauthorized_access', 'harassment', 'policy_violation', 'other')),
  details TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'investigating', 'resolved', 'dismissed')),
  admin_notes TEXT NOT NULL DEFAULT '',
  resolved_by TEXT REFERENCES profiles(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TRIGGER IF NOT EXISTS assets_owner_insert
BEFORE INSERT ON assets
WHEN NOT EXISTS (SELECT 1 FROM estates WHERE id=NEW.estate_id AND owner_id=NEW.owner_id)
BEGIN SELECT RAISE(ABORT, 'estate owner mismatch'); END;
CREATE TRIGGER IF NOT EXISTS assets_owner_update
BEFORE UPDATE OF estate_id, owner_id ON assets
WHEN NOT EXISTS (SELECT 1 FROM estates WHERE id=NEW.estate_id AND owner_id=NEW.owner_id)
BEGIN SELECT RAISE(ABORT, 'estate owner mismatch'); END;
CREATE TRIGGER IF NOT EXISTS beneficiaries_owner_insert
BEFORE INSERT ON beneficiaries
WHEN NOT EXISTS (SELECT 1 FROM estates WHERE id=NEW.estate_id AND owner_id=NEW.owner_id)
BEGIN SELECT RAISE(ABORT, 'estate owner mismatch'); END;
CREATE TRIGGER IF NOT EXISTS beneficiaries_owner_update
BEFORE UPDATE OF estate_id, owner_id ON beneficiaries
WHEN NOT EXISTS (SELECT 1 FROM estates WHERE id=NEW.estate_id AND owner_id=NEW.owner_id)
BEGIN SELECT RAISE(ABORT, 'estate owner mismatch'); END;
CREATE TRIGGER IF NOT EXISTS trusted_verifiers_owner_insert
BEFORE INSERT ON trusted_verifiers
WHEN NOT EXISTS (SELECT 1 FROM estates WHERE id=NEW.estate_id AND owner_id=NEW.owner_id)
BEGIN SELECT RAISE(ABORT, 'estate owner mismatch'); END;
CREATE TRIGGER IF NOT EXISTS trusted_verifiers_owner_update
BEFORE UPDATE OF estate_id, owner_id ON trusted_verifiers
WHEN NOT EXISTS (SELECT 1 FROM estates WHERE id=NEW.estate_id AND owner_id=NEW.owner_id)
BEGIN SELECT RAISE(ABORT, 'estate owner mismatch'); END;
CREATE TRIGGER IF NOT EXISTS prevent_estate_owner_mismatch
BEFORE UPDATE OF owner_id ON estates WHEN NEW.owner_id <> OLD.owner_id AND (
  EXISTS (SELECT 1 FROM assets WHERE estate_id=OLD.id) OR
  EXISTS (SELECT 1 FROM beneficiaries WHERE estate_id=OLD.id) OR
  EXISTS (SELECT 1 FROM trusted_verifiers WHERE estate_id=OLD.id))
BEGIN SELECT RAISE(ABORT, 'estate owner mismatch'); END;
CREATE TABLE IF NOT EXISTS rate_limits (key TEXT PRIMARY KEY, window_start INTEGER NOT NULL, count INTEGER NOT NULL);
`;

export const STORAGE_ACCOUNTING_DDL = `
UPDATE estates SET storage_used_bytes=(SELECT COALESCE(SUM(file_size_bytes),0) FROM asset_files WHERE estate_id=estates.id)+(SELECT COALESCE(SUM(file_size_bytes),0) FROM verification_evidence WHERE estate_id=estates.id)+(SELECT COALESCE(SUM(attachment_size_bytes),0) FROM legacy_messages WHERE estate_id=estates.id);
CREATE TRIGGER release_asset_files_bytes AFTER DELETE ON asset_files BEGIN
  UPDATE estates SET storage_used_bytes=max(0,storage_used_bytes-coalesce(OLD.file_size_bytes,0)) WHERE id=OLD.estate_id;
END;
CREATE TRIGGER release_verification_evidence_bytes AFTER DELETE ON verification_evidence BEGIN
  UPDATE estates SET storage_used_bytes=max(0,storage_used_bytes-coalesce(OLD.file_size_bytes,0)) WHERE id=OLD.estate_id;
END;
CREATE TRIGGER release_legacy_messages_bytes AFTER DELETE ON legacy_messages BEGIN
  UPDATE estates SET storage_used_bytes=max(0,storage_used_bytes-coalesce(OLD.attachment_size_bytes,0)) WHERE id=OLD.estate_id;
END;

CREATE TRIGGER evidence_insert_guard BEFORE INSERT ON verification_evidence
WHEN NOT EXISTS (SELECT 1 FROM access_requests WHERE id=NEW.access_request_id AND estate_id=NEW.estate_id
  AND status IN ('submitted','awaiting_verification','under_review','additional_evidence_required','approved'))
  OR (SELECT count(*) FROM verification_evidence WHERE access_request_id=NEW.access_request_id)>=10
BEGIN
  SELECT RAISE(ABORT,'Evidence upload limit reached or request closed');
END;
`;

export const BENEFICIARY_SUMMARY_DDL = `
CREATE VIEW IF NOT EXISTS beneficiary_estate_summary AS
SELECT b.user_id,b.id AS beneficiary_id,b.status AS membership_status,b.relationship,
  e.id AS estate_id,e.name AS estate_name,e.status AS estate_status,p.full_name AS owner_name
FROM beneficiaries b JOIN estates e ON e.id=b.estate_id JOIN profiles p ON p.id=e.owner_id;
CREATE VIEW IF NOT EXISTS beneficiary_asset_summary AS
SELECT b.user_id,b.id AS beneficiary_id,ap.id AS permission_id,a.id AS asset_id,a.estate_id,a.name,a.category,
  a.access_conditions,ap.permission_level,a.metadata_encrypted,g.expires_at,
  CASE WHEN g.expires_at IS NOT NULL THEN a.description END AS description,
  CASE WHEN g.expires_at IS NOT NULL THEN a.masked_reference END AS masked_reference,
  CASE WHEN g.expires_at IS NOT NULL THEN a.institution_name END AS institution_name
FROM beneficiaries b JOIN asset_permissions ap ON ap.beneficiary_id=b.id AND ap.estate_id=b.estate_id
JOIN assets a ON a.id=ap.asset_id AND a.estate_id=b.estate_id
LEFT JOIN (SELECT beneficiary_id,asset_id,estate_id,max(expires_at) AS expires_at FROM access_grants
  WHERE status='active' AND revoked_at IS NULL AND expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now') GROUP BY beneficiary_id,asset_id,estate_id) g
  ON g.beneficiary_id=b.id AND g.asset_id=a.id AND g.estate_id=b.estate_id
WHERE b.status='accepted' AND b.revoked_at IS NULL AND ap.revoked_at IS NULL;
CREATE VIEW IF NOT EXISTS beneficiary_file_summary AS
SELECT a.user_id,a.beneficiary_id,f.asset_id,f.id,f.sanitized_filename,f.mime_type,f.file_size_bytes,f.preview_safe
FROM beneficiary_asset_summary a JOIN asset_files f ON f.asset_id=a.asset_id AND f.estate_id=a.estate_id
WHERE a.expires_at IS NOT NULL;
CREATE VIEW IF NOT EXISTS beneficiary_message_summary AS
SELECT b.user_id,b.id AS beneficiary_id,m.id,m.title,m.attachment_filename,m.created_at
FROM beneficiaries b JOIN legacy_messages m ON m.beneficiary_id=b.id AND m.estate_id=b.estate_id
WHERE b.status='accepted' AND b.revoked_at IS NULL AND m.status='released';
`;
