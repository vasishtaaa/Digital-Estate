-- ==============================================================================
-- DigitalEstate PostgreSQL Migration 002
-- Private Supabase Storage buckets and strict Row-Level Security (RLS) policies
-- ==============================================================================

-- Create strictly PRIVATE storage buckets (public = false)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('vault-files', 'vault-files', false, 20971520, ARRAY['application/octet-stream']),
  ('evidence-files', 'evidence-files', false, 20971520, ARRAY['application/octet-stream']),
  ('legacy-attachments', 'legacy-attachments', false, 20971520, ARRAY['application/octet-stream'])
ON CONFLICT (id) DO NOTHING;

-- Enable RLS across all 20 tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.estates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.asset_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.beneficiaries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trusted_verifiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.asset_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.checkin_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.checkin_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.access_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.request_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verification_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verification_evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.access_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.legacy_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.emergency_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.misuse_reports ENABLE ROW LEVEL SECURITY;

-- Helper functions for RLS role checks
CREATE OR REPLACE FUNCTION public.is_platform_admin()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND platform_role = 'admin' AND account_status = 'active'
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.is_estate_owner(target_estate_id UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.estates
    WHERE id = target_estate_id AND owner_id = auth.uid()
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.is_accepted_beneficiary(target_estate_id UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.beneficiaries
    WHERE estate_id = target_estate_id
      AND user_id = auth.uid()
      AND status = 'accepted'
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.is_accepted_verifier(target_estate_id UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.trusted_verifiers
    WHERE estate_id = target_estate_id
      AND user_id = auth.uid()
      AND status = 'accepted'
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Profiles policies
CREATE POLICY "Users read own profile" ON public.profiles
  FOR SELECT USING (id = auth.uid() OR public.is_platform_admin());

CREATE POLICY "Users update own profile" ON public.profiles
  FOR UPDATE USING (id = auth.uid())
  WITH CHECK (id = auth.uid() AND platform_role = 'user');

-- Estates policies
CREATE POLICY "Owners, beneficiaries, verifiers, and admins can read estate metadata" ON public.estates
  FOR SELECT USING (
    owner_id = auth.uid()
    OR public.is_accepted_beneficiary(id)
    OR public.is_accepted_verifier(id)
    OR public.is_platform_admin()
  );

CREATE POLICY "Owners manage their estates" ON public.estates
  FOR ALL USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());

-- Assets policies: beneficiaries can ONLY read assets explicitly assigned OR granted to them!
-- Verifiers and Admins NEVER get direct SELECT access to private asset rows.
CREATE POLICY "Owners full asset access" ON public.assets
  FOR ALL USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());

CREATE POLICY "Beneficiaries read only assigned or granted assets" ON public.assets
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.asset_permissions ap
      JOIN public.beneficiaries b ON b.id = ap.beneficiary_id
      WHERE ap.asset_id = assets.id
        AND ap.revoked_at IS NULL
        AND b.user_id = auth.uid()
        AND b.status = 'accepted'
    )
  );

-- Asset files: only owner or beneficiary with active, non-expired, non-revoked access_grant!
CREATE POLICY "Owners full asset_files access" ON public.asset_files
  FOR ALL USING (public.is_estate_owner(estate_id)) WITH CHECK (public.is_estate_owner(estate_id));

CREATE POLICY "Beneficiaries read released asset_files only with active grant" ON public.asset_files
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.access_grants ag
      JOIN public.beneficiaries b ON b.id = ag.beneficiary_id
      WHERE ag.asset_id = asset_files.asset_id
        AND ag.status = 'active'
        AND ag.revoked_at IS NULL
        AND ag.expires_at > NOW()
        AND b.user_id = auth.uid()
        AND b.status = 'accepted'
    )
  );

-- Beneficiaries & Trusted Verifiers
CREATE POLICY "Owners manage beneficiaries" ON public.beneficiaries
  FOR ALL USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());

CREATE POLICY "Beneficiaries view own nomination" ON public.beneficiaries
  FOR SELECT USING (user_id = auth.uid());

CREATE POLICY "Owners manage verifiers" ON public.trusted_verifiers
  FOR ALL USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());

CREATE POLICY "Verifiers view own appointment" ON public.trusted_verifiers
  FOR SELECT USING (user_id = auth.uid());

-- Invitations
CREATE POLICY "Owners or invitees view invitations" ON public.invitations
  FOR SELECT USING (
    invited_by = auth.uid()
    OR LOWER(invitee_email) = LOWER((SELECT email FROM public.profiles WHERE id = auth.uid()))
  );

-- Asset permissions
CREATE POLICY "Owners manage asset permissions" ON public.asset_permissions
  FOR ALL USING (public.is_estate_owner(estate_id)) WITH CHECK (public.is_estate_owner(estate_id));

CREATE POLICY "Beneficiaries read own permissions" ON public.asset_permissions
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.beneficiaries b
      WHERE b.id = asset_permissions.beneficiary_id AND b.user_id = auth.uid()
    )
  );

-- Check-in settings & history
CREATE POLICY "Owners manage checkin settings" ON public.checkin_settings
  FOR ALL USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());

CREATE POLICY "Owners read checkin history" ON public.checkin_history
  FOR SELECT USING (owner_id = auth.uid() OR public.is_accepted_verifier(estate_id));

-- Access Requests & Request Assets
CREATE POLICY "Owners, requesters, and verifiers read access requests" ON public.access_requests
  FOR SELECT USING (
    public.is_estate_owner(estate_id)
    OR requester_user_id = auth.uid()
    OR public.is_accepted_verifier(estate_id)
    OR public.is_platform_admin()
  );

CREATE POLICY "Accepted beneficiaries submit requests" ON public.access_requests
  FOR INSERT WITH CHECK (
    requester_user_id = auth.uid()
    AND public.is_accepted_beneficiary(estate_id)
  );

-- Verification Votes: Verifiers cannot vote on requests they submitted themselves
CREATE POLICY "Owners and verifiers read votes" ON public.verification_votes
  FOR SELECT USING (
    public.is_estate_owner(estate_id)
    OR public.is_accepted_verifier(estate_id)
  );

CREATE POLICY "Verifiers cast non-self vote" ON public.verification_votes
  FOR INSERT WITH CHECK (
    verifier_user_id = auth.uid()
    AND public.is_accepted_verifier(estate_id)
    AND NOT EXISTS (
      SELECT 1 FROM public.access_requests ar
      WHERE ar.id = access_request_id AND ar.requester_user_id = auth.uid()
    )
  );

-- Verification Evidence: Only owner, uploader, and accepted verifiers of that estate
CREATE POLICY "Authorized reviewers read evidence" ON public.verification_evidence
  FOR SELECT USING (
    public.is_estate_owner(estate_id)
    OR uploaded_by = auth.uid()
    OR public.is_accepted_verifier(estate_id)
  );

-- Access Grants
CREATE POLICY "Owners and granted beneficiaries read access grants" ON public.access_grants
  FOR SELECT USING (
    public.is_estate_owner(estate_id)
    OR EXISTS (
      SELECT 1 FROM public.beneficiaries b
      WHERE b.id = access_grants.beneficiary_id AND b.user_id = auth.uid()
    )
  );

-- Notifications
CREATE POLICY "Users read and update own notifications" ON public.notifications
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- Audit logs: append-only (INSERT allowed via server/service role, SELECT scoped by estate owner/admin; NO UPDATE/DELETE)
CREATE POLICY "Estate owners and admins read audit logs" ON public.audit_logs
  FOR SELECT USING (
    (estate_id IS NOT NULL AND public.is_estate_owner(estate_id))
    OR actor_id = auth.uid()
    OR public.is_platform_admin()
  );

-- Legacy messages: encrypted body only visible to owner, or beneficiary when released
CREATE POLICY "Owners manage legacy messages" ON public.legacy_messages
  FOR ALL USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());

CREATE POLICY "Beneficiaries read released legacy messages" ON public.legacy_messages
  FOR SELECT USING (
    status = 'released'
    AND EXISTS (
      SELECT 1 FROM public.beneficiaries b
      WHERE b.id = legacy_messages.beneficiary_id AND b.user_id = auth.uid()
    )
  );

-- Emergency cards: owners manage; public reads only via server-side sanitized token lookup
CREATE POLICY "Owners manage emergency cards" ON public.emergency_cards
  FOR ALL USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());

-- Misuse reports
CREATE POLICY "Users create reports and admins manage them" ON public.misuse_reports
  FOR SELECT USING (reported_by = auth.uid() OR public.is_platform_admin());

CREATE POLICY "Authenticated users submit misuse reports" ON public.misuse_reports
  FOR INSERT WITH CHECK (reported_by = auth.uid());
