BEGIN;
ALTER TABLE public.checkin_settings ADD COLUMN last_reminder_at timestamptz;
CREATE FUNCTION public.claim_checkin(p_id uuid, p_status text, p_version timestamptz,
  p_due timestamptz, p_count integer, p_next text, p_grace timestamptz, p_last timestamptz)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE target uuid;
BEGIN
  IF NOT ((p_status = 'active' AND p_next IN ('active','overdue')) OR
          (p_status = 'overdue' AND p_next IN ('overdue','verification_triggered'))) THEN
    RETURN false;
  END IF;
  UPDATE public.checkin_settings c SET status=p_next, grace_expires_at=p_grace,
    reminder_sent_count=p_count + CASE WHEN p_status=p_next THEN 1 ELSE 0 END,
    last_reminder_at=p_last
    WHERE id=p_id AND status=p_status AND updated_at=p_version AND next_checkin_due_at=p_due
      AND reminder_sent_count=p_count
    RETURNING estate_id INTO target;
  IF NOT FOUND THEN RETURN false; END IF;
  PERFORM 1 FROM public.estates e JOIN public.checkin_settings c
    ON e.id=c.estate_id AND e.owner_id=c.owner_id
    WHERE e.id=target AND e.status IN ('active','checkin_overdue') FOR UPDATE OF e;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invalid estate state'; END IF;
  IF p_next<>p_status THEN
    UPDATE public.estates SET status=CASE WHEN p_next='overdue' THEN 'checkin_overdue'
      ELSE 'verification_required' END WHERE id=target;
  END IF;
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.claim_checkin FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_checkin TO service_role;

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON ALL TABLES IN SCHEMA public FROM authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLES FROM anon, authenticated;
GRANT SELECT, INSERT ON public.demo_estates, public.demo_records TO authenticated;
GRANT UPDATE (last_checkin) ON public.demo_estates TO authenticated;
REVOKE SELECT ON public.invitations, public.emergency_cards, public.verification_evidence,
  public.asset_files, public.legacy_messages FROM authenticated;

DROP POLICY "Owners manage their estates" ON public.estates;
-- Existing estate metadata SELECT policy includes the owner.
DROP POLICY "Authenticated users submit misuse reports" ON public.misuse_reports;
DROP POLICY "Accepted beneficiaries submit requests" ON public.access_requests;
DROP POLICY "Verifiers cast non-self vote" ON public.verification_votes;
DROP POLICY "Users read and update own notifications" ON public.notifications;
CREATE POLICY "Users read own notifications" ON public.notifications FOR SELECT TO authenticated USING (user_id = auth.uid());
DROP POLICY "Owners full asset access" ON public.assets;
CREATE POLICY "Owners read assets" ON public.assets FOR SELECT TO authenticated USING (public.is_estate_owner(estate_id));
DROP POLICY "Owners full asset_files access" ON public.asset_files;
CREATE POLICY "Owners read asset_files" ON public.asset_files FOR SELECT TO authenticated USING (public.is_estate_owner(estate_id));
DROP POLICY "Owners manage beneficiaries" ON public.beneficiaries;
CREATE POLICY "Owners read beneficiaries" ON public.beneficiaries FOR SELECT TO authenticated USING (public.is_estate_owner(estate_id));
DROP POLICY "Owners manage verifiers" ON public.trusted_verifiers;
CREATE POLICY "Owners read trusted_verifiers" ON public.trusted_verifiers FOR SELECT TO authenticated USING (public.is_estate_owner(estate_id));
DROP POLICY "Owners manage asset permissions" ON public.asset_permissions;
CREATE POLICY "Owners read asset_permissions" ON public.asset_permissions FOR SELECT TO authenticated USING (public.is_estate_owner(estate_id));
DROP POLICY "Owners manage checkin settings" ON public.checkin_settings;
CREATE POLICY "Owners read checkin_settings" ON public.checkin_settings FOR SELECT TO authenticated USING (public.is_estate_owner(estate_id));
DROP POLICY "Owners manage legacy messages" ON public.legacy_messages;
CREATE POLICY "Owners read legacy_messages" ON public.legacy_messages FOR SELECT TO authenticated USING (public.is_estate_owner(estate_id));
DROP POLICY "Owners manage emergency cards" ON public.emergency_cards;
CREATE POLICY "Owners read emergency_cards" ON public.emergency_cards FOR SELECT TO authenticated USING (public.is_estate_owner(estate_id));
ALTER TABLE public.estates ADD CONSTRAINT estates_id_owner_uniq UNIQUE (id, owner_id);
ALTER TABLE public.assets ADD CONSTRAINT assets_estate_owner_fk
  FOREIGN KEY (estate_id, owner_id) REFERENCES public.estates (id, owner_id) NOT VALID;
ALTER TABLE public.beneficiaries ADD CONSTRAINT beneficiaries_estate_owner_fk
  FOREIGN KEY (estate_id, owner_id) REFERENCES public.estates (id, owner_id) NOT VALID;
ALTER TABLE public.trusted_verifiers ADD CONSTRAINT trusted_verifiers_estate_owner_fk
  FOREIGN KEY (estate_id, owner_id) REFERENCES public.estates (id, owner_id) NOT VALID;
DROP POLICY "Users update own profile" ON public.profiles;

CREATE FUNCTION public.respond_pending_invitation(p_id uuid, p_status text, p_user uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE inv public.invitations%ROWTYPE;
BEGIN
  IF p_status NOT IN ('accepted','declined','expired') THEN RETURN NULL; END IF;
  UPDATE public.invitations SET status=p_status, responded_at=now()
    WHERE id=p_id AND status='pending' AND (expires_at>now() OR p_status='expired')
    RETURNING * INTO inv;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF p_status='expired' THEN RETURN to_jsonb(inv); END IF;
  IF inv.role_type='beneficiary' THEN
    UPDATE public.beneficiaries SET status=p_status,user_id=p_user,
      accepted_at=CASE WHEN p_status='accepted' THEN now() END
      WHERE id=inv.target_record_id AND estate_id=inv.estate_id AND status='invited'
        AND revoked_at IS NULL AND lower(email)=lower(inv.invitee_email);
  ELSE
    UPDATE public.trusted_verifiers SET status=p_status,user_id=p_user,
      accepted_at=CASE WHEN p_status='accepted' THEN now() END
      WHERE id=inv.target_record_id AND estate_id=inv.estate_id AND status='invited'
        AND revoked_at IS NULL AND lower(email)=lower(inv.invitee_email);
  END IF;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invitation target unavailable'; END IF;
  RETURN to_jsonb(inv);
END $$;
REVOKE ALL ON FUNCTION public.respond_pending_invitation FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.respond_pending_invitation TO service_role;
ALTER TABLE public.profiles
  ADD COLUMN mfa_pending_secret_encrypted text,
  ADD COLUMN mfa_last_used_step bigint;
COMMIT;
