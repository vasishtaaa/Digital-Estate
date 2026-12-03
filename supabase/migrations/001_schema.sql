-- ==============================================================================
-- DigitalEstate PostgreSQL Schema Migration 001
-- Normalized relational database with PKs, FKs, unique constraints, indexes,
-- check constraints, and updated_at triggers.
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Shared updated_at trigger function
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 1. Profiles
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  preferred_name TEXT,
  phone TEXT,
  platform_role TEXT NOT NULL DEFAULT 'user' CHECK (platform_role IN ('user', 'admin')),
  account_status TEXT NOT NULL DEFAULT 'active' CHECK (account_status IN ('active', 'suspended', 'locked')),
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  mfa_secret_encrypted TEXT,
  is_demo_account BOOLEAN NOT NULL DEFAULT FALSE,
  failed_login_attempts INTEGER NOT NULL DEFAULT 0 CHECK (failed_login_attempts >= 0),
  locked_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profiles_email ON public.profiles(email);
CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. Estates
CREATE TABLE IF NOT EXISTS public.estates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK (
    status IN ('active', 'checkin_overdue', 'verification_required', 'access_released', 'locked')
  ),
  storage_quota_bytes BIGINT NOT NULL DEFAULT 104857600 CHECK (storage_quota_bytes > 0),
  storage_used_bytes BIGINT NOT NULL DEFAULT 0 CHECK (storage_used_bytes >= 0),
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_estates_owner_id ON public.estates(owner_id);
CREATE TRIGGER trg_estates_updated_at BEFORE UPDATE ON public.estates
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Assets
CREATE TABLE IF NOT EXISTS public.assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  estate_id UUID NOT NULL REFERENCES public.estates(id) ON DELETE CASCADE,
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (
    category IN (
      'bank_account',
      'insurance_policy',
      'investment',
      'property_document',
      'loan_liability',
      'business_document',
      'digital_recovery',
      'personal_document',
      'legal_document',
      'personal_message',
      'other'
    )
  ),
  description TEXT NOT NULL DEFAULT '',
  institution_name TEXT NOT NULL DEFAULT '',
  masked_reference TEXT NOT NULL DEFAULT '',
  estimated_value NUMERIC(14, 2) CHECK (estimated_value IS NULL OR estimated_value >= 0),
  currency TEXT NOT NULL DEFAULT 'USD',
  access_conditions TEXT NOT NULL DEFAULT 'Release only after multi-person verification and waiting period completion',
  sensitivity_level TEXT NOT NULL DEFAULT 'high' CHECK (sensitivity_level IN ('standard', 'high', 'critical')),
  is_essential BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_assets_estate_id ON public.assets(estate_id);
CREATE INDEX IF NOT EXISTS idx_assets_category ON public.assets(category);
CREATE TRIGGER trg_assets_updated_at BEFORE UPDATE ON public.assets
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. Asset Files (AES-256-GCM encrypted metadata)
CREATE TABLE IF NOT EXISTS public.asset_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_id UUID NOT NULL REFERENCES public.assets(id) ON DELETE CASCADE,
  estate_id UUID NOT NULL REFERENCES public.estates(id) ON DELETE CASCADE,
  uploaded_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  original_filename TEXT NOT NULL,
  sanitized_filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_extension TEXT NOT NULL,
  file_size_bytes BIGINT NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 20971520),
  sha256_checksum TEXT NOT NULL,
  storage_bucket TEXT NOT NULL,
  storage_path TEXT NOT NULL UNIQUE,
  encryption_alg TEXT NOT NULL DEFAULT 'aes-256-gcm',
  encryption_iv TEXT NOT NULL,
  encryption_auth_tag TEXT NOT NULL,
  encryption_key_id TEXT NOT NULL,
  preview_safe BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_asset_files_asset_id ON public.asset_files(asset_id);
CREATE INDEX IF NOT EXISTS idx_asset_files_estate_id ON public.asset_files(estate_id);
CREATE TRIGGER trg_asset_files_updated_at BEFORE UPDATE ON public.asset_files
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. Beneficiaries
CREATE TABLE IF NOT EXISTS public.beneficiaries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  estate_id UUID NOT NULL REFERENCES public.estates(id) ON DELETE CASCADE,
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  relationship TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'invited' CHECK (status IN ('invited', 'accepted', 'declined', 'revoked')),
  invited_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  accepted_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (estate_id, email)
);

CREATE INDEX IF NOT EXISTS idx_beneficiaries_estate_id ON public.beneficiaries(estate_id);
CREATE INDEX IF NOT EXISTS idx_beneficiaries_user_id ON public.beneficiaries(user_id);
CREATE TRIGGER trg_beneficiaries_updated_at BEFORE UPDATE ON public.beneficiaries
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 6. Trusted Verifiers
CREATE TABLE IF NOT EXISTS public.trusted_verifiers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  estate_id UUID NOT NULL REFERENCES public.estates(id) ON DELETE CASCADE,
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  relationship TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'invited' CHECK (status IN ('invited', 'accepted', 'declined', 'revoked')),
  invited_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  accepted_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (estate_id, email)
);

CREATE INDEX IF NOT EXISTS idx_trusted_verifiers_estate_id ON public.trusted_verifiers(estate_id);
CREATE INDEX IF NOT EXISTS idx_trusted_verifiers_user_id ON public.trusted_verifiers(user_id);
CREATE TRIGGER trg_trusted_verifiers_updated_at BEFORE UPDATE ON public.trusted_verifiers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 7. Invitations
CREATE TABLE IF NOT EXISTS public.invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  estate_id UUID NOT NULL REFERENCES public.estates(id) ON DELETE CASCADE,
  invited_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  invitee_email TEXT NOT NULL,
  invitee_name TEXT NOT NULL,
  role_type TEXT NOT NULL CHECK (role_type IN ('beneficiary', 'verifier')),
  target_record_id UUID NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'expired', 'revoked')),
  expires_at TIMESTAMPTZ NOT NULL,
  responded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_invitations_email ON public.invitations(invitee_email);
CREATE INDEX IF NOT EXISTS idx_invitations_estate_id ON public.invitations(estate_id);
CREATE TRIGGER trg_invitations_updated_at BEFORE UPDATE ON public.invitations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 8. Asset Permissions
CREATE TABLE IF NOT EXISTS public.asset_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  estate_id UUID NOT NULL REFERENCES public.estates(id) ON DELETE CASCADE,
  asset_id UUID NOT NULL REFERENCES public.assets(id) ON DELETE CASCADE,
  beneficiary_id UUID NOT NULL REFERENCES public.beneficiaries(id) ON DELETE CASCADE,
  permission_level TEXT NOT NULL CHECK (permission_level IN ('view', 'download', 'view_and_download')),
  granted_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (asset_id, beneficiary_id)
);

CREATE INDEX IF NOT EXISTS idx_asset_permissions_beneficiary ON public.asset_permissions(beneficiary_id);
CREATE INDEX IF NOT EXISTS idx_asset_permissions_asset ON public.asset_permissions(asset_id);
CREATE TRIGGER trg_asset_permissions_updated_at BEFORE UPDATE ON public.asset_permissions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 9. Check-in Settings (Dead Man's Switch)
CREATE TABLE IF NOT EXISTS public.checkin_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  estate_id UUID NOT NULL UNIQUE REFERENCES public.estates(id) ON DELETE CASCADE,
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  interval_days INTEGER NOT NULL DEFAULT 30 CHECK (interval_days >= 1 AND interval_days <= 365),
  interval_preset TEXT NOT NULL DEFAULT '30' CHECK (interval_preset IN ('7', '15', '30', '60', '90', 'custom')),
  grace_period_days INTEGER NOT NULL DEFAULT 7 CHECK (grace_period_days >= 1 AND grace_period_days <= 60),
  required_verifier_approvals INTEGER NOT NULL DEFAULT 2 CHECK (required_verifier_approvals >= 1 AND required_verifier_approvals <= 10),
  waiting_period_hours INTEGER NOT NULL DEFAULT 48 CHECK (waiting_period_hours >= 0 AND waiting_period_hours <= 720),
  next_checkin_due_at TIMESTAMPTZ NOT NULL,
  last_checkin_at TIMESTAMPTZ,
  grace_expires_at TIMESTAMPTZ,
  reminder_sent_count INTEGER NOT NULL DEFAULT 0 CHECK (reminder_sent_count >= 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (
    status IN ('active', 'paused', 'overdue', 'grace_expired', 'verification_triggered')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_checkin_settings_updated_at BEFORE UPDATE ON public.checkin_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 10. Check-in History
CREATE TABLE IF NOT EXISTS public.checkin_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  estate_id UUID NOT NULL REFERENCES public.estates(id) ON DELETE CASCADE,
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  action TEXT NOT NULL CHECK (
    action IN ('configured', 'confirmed', 'reminder_sent', 'missed', 'grace_expired', 'verification_triggered', 'demo_simulated')
  ),
  notes TEXT NOT NULL DEFAULT '',
  performed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_checkin_history_estate_id ON public.checkin_history(estate_id);

-- 11. Access Requests
CREATE TABLE IF NOT EXISTS public.access_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  estate_id UUID NOT NULL REFERENCES public.estates(id) ON DELETE CASCADE,
  beneficiary_id UUID NOT NULL REFERENCES public.beneficiaries(id) ON DELETE CASCADE,
  requester_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reason TEXT NOT NULL CHECK (reason IN ('deceased', 'incapacitated', 'medical_emergency', 'other')),
  explanation TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (
    status IN (
      'submitted',
      'awaiting_verification',
      'under_review',
      'additional_evidence_required',
      'approved',
      'rejected',
      'access_granted',
      'cancelled',
      'expired',
      'revoked'
    )
  ),
  required_approvals_snapshot INTEGER NOT NULL DEFAULT 2 CHECK (required_approvals_snapshot >= 1),
  waiting_period_hours_snapshot INTEGER NOT NULL DEFAULT 48 CHECK (waiting_period_hours_snapshot >= 0),
  approved_at TIMESTAMPTZ,
  waiting_period_ends_at TIMESTAMPTZ,
  access_granted_at TIMESTAMPTZ,
  cancelled_by_owner_at TIMESTAMPTZ,
  cancellation_reason TEXT,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_access_requests_estate_id ON public.access_requests(estate_id);
CREATE INDEX IF NOT EXISTS idx_access_requests_requester ON public.access_requests(requester_user_id);
CREATE TRIGGER trg_access_requests_updated_at BEFORE UPDATE ON public.access_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 12. Request Assets (many-to-many join)
CREATE TABLE IF NOT EXISTS public.request_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  access_request_id UUID NOT NULL REFERENCES public.access_requests(id) ON DELETE CASCADE,
  asset_id UUID NOT NULL REFERENCES public.assets(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (access_request_id, asset_id)
);

-- 13. Verification Votes (unique per request + verifier prevents duplicate votes)
CREATE TABLE IF NOT EXISTS public.verification_votes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  access_request_id UUID NOT NULL REFERENCES public.access_requests(id) ON DELETE CASCADE,
  estate_id UUID NOT NULL REFERENCES public.estates(id) ON DELETE CASCADE,
  verifier_id UUID NOT NULL REFERENCES public.trusted_verifiers(id) ON DELETE CASCADE,
  verifier_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  decision TEXT NOT NULL CHECK (decision IN ('approve', 'reject', 'request_more_evidence')),
  comment TEXT NOT NULL,
  voted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (access_request_id, verifier_id)
);

CREATE INDEX IF NOT EXISTS idx_verification_votes_request_id ON public.verification_votes(access_request_id);

-- 14. Verification Evidence (encrypted private uploads)
CREATE TABLE IF NOT EXISTS public.verification_evidence (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  access_request_id UUID NOT NULL REFERENCES public.access_requests(id) ON DELETE CASCADE,
  estate_id UUID NOT NULL REFERENCES public.estates(id) ON DELETE CASCADE,
  uploaded_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  document_type TEXT NOT NULL CHECK (document_type IN ('death_certificate', 'medical_record', 'legal_affidavit', 'other')),
  description TEXT NOT NULL DEFAULT '',
  original_filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size_bytes BIGINT NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 20971520),
  sha256_checksum TEXT NOT NULL,
  storage_bucket TEXT NOT NULL,
  storage_path TEXT NOT NULL UNIQUE,
  encryption_iv TEXT NOT NULL,
  encryption_auth_tag TEXT NOT NULL,
  encryption_key_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_verification_evidence_request ON public.verification_evidence(access_request_id);

-- 15. Access Grants (time-limited authorized release)
CREATE TABLE IF NOT EXISTS public.access_grants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  access_request_id UUID NOT NULL REFERENCES public.access_requests(id) ON DELETE CASCADE,
  estate_id UUID NOT NULL REFERENCES public.estates(id) ON DELETE CASCADE,
  beneficiary_id UUID NOT NULL REFERENCES public.beneficiaries(id) ON DELETE CASCADE,
  asset_id UUID NOT NULL REFERENCES public.assets(id) ON DELETE CASCADE,
  permission_level TEXT NOT NULL CHECK (permission_level IN ('view', 'download', 'view_and_download')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked', 'expired')),
  granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  revoked_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (access_request_id, beneficiary_id, asset_id)
);

CREATE INDEX IF NOT EXISTS idx_access_grants_beneficiary ON public.access_grants(beneficiary_id);
CREATE TRIGGER trg_access_grants_updated_at BEFORE UPDATE ON public.access_grants
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 16. Notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  estate_id UUID REFERENCES public.estates(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (
    type IN (
      'upcoming_checkin',
      'missed_checkin',
      'beneficiary_invitation',
      'verifier_invitation',
      'emergency_access_request',
      'verification_approval',
      'verification_rejection',
      'access_granted',
      'permission_changed',
      'suspicious_activity'
    )
  ),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  action_url TEXT,
  delivery_channel TEXT NOT NULL DEFAULT 'in_app' CHECK (delivery_channel IN ('in_app', 'email_provider', 'dev_simulator')),
  email_subject TEXT,
  email_preview TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON public.notifications(user_id);

-- 17. Audit Logs (strictly append-only; IDs stored without FK cascades so deletions never trigger UPDATE)
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  estate_id UUID,
  actor_id UUID,
  actor_email TEXT NOT NULL DEFAULT 'system',
  actor_role TEXT NOT NULL DEFAULT 'system',
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('success', 'denied', 'error')),
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_estate_id ON public.audit_logs(estate_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_id ON public.audit_logs(actor_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs(created_at DESC);

CREATE OR REPLACE FUNCTION public.prevent_audit_log_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only; UPDATE and DELETE are forbidden';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_audit_logs_immutable_update
  BEFORE UPDATE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_log_mutation();

CREATE TRIGGER trg_audit_logs_immutable_delete
  BEFORE DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_log_mutation();

-- 18. Legacy Messages (encrypted conditional personal letters)
CREATE TABLE IF NOT EXISTS public.legacy_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  estate_id UUID NOT NULL REFERENCES public.estates(id) ON DELETE CASCADE,
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  beneficiary_id UUID NOT NULL REFERENCES public.beneficiaries(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  encrypted_body TEXT NOT NULL,
  body_iv TEXT NOT NULL,
  body_auth_tag TEXT NOT NULL,
  body_key_id TEXT NOT NULL,
  release_condition TEXT NOT NULL DEFAULT 'upon_emergency_grant' CHECK (
    release_condition IN ('upon_emergency_grant', 'upon_incapacity_or_death')
  ),
  status TEXT NOT NULL DEFAULT 'sealed' CHECK (status IN ('draft', 'sealed', 'released', 'revoked')),
  attachment_filename TEXT,
  attachment_mime_type TEXT,
  attachment_size_bytes BIGINT,
  attachment_storage_path TEXT,
  attachment_iv TEXT,
  attachment_auth_tag TEXT,
  attachment_key_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_legacy_messages_estate_id ON public.legacy_messages(estate_id);
CREATE TRIGGER trg_legacy_messages_updated_at BEFORE UPDATE ON public.legacy_messages
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 19. Emergency Information Cards (public revocable URL, zero vault data)
CREATE TABLE IF NOT EXISTS public.emergency_cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  estate_id UUID NOT NULL UNIQUE REFERENCES public.estates(id) ON DELETE CASCADE,
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  public_token TEXT NOT NULL UNIQUE,
  preferred_name TEXT NOT NULL,
  emergency_contact_name TEXT NOT NULL,
  emergency_contact_phone TEXT NOT NULL,
  blood_group TEXT DEFAULT '',
  medical_notes TEXT DEFAULT '',
  general_instructions TEXT DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  revoked_at TIMESTAMPTZ,
  last_rotated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_emergency_cards_token ON public.emergency_cards(public_token);
CREATE TRIGGER trg_emergency_cards_updated_at BEFORE UPDATE ON public.emergency_cards
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 20. Misuse Reports (for System Administrator review)
CREATE TABLE IF NOT EXISTS public.misuse_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  estate_id UUID REFERENCES public.estates(id) ON DELETE SET NULL,
  reported_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  target_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  category TEXT NOT NULL CHECK (category IN ('fraudulent_request', 'unauthorized_access', 'harassment', 'policy_violation', 'other')),
  details TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'investigating', 'resolved', 'dismissed')),
  admin_notes TEXT DEFAULT '',
  resolved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_misuse_reports_updated_at BEFORE UPDATE ON public.misuse_reports
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
